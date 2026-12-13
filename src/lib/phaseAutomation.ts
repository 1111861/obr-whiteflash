import OBR from "@owlbear-rodeo/sdk";
import {
  PHASE_AUTOMATIONS_KEY,
  PHASE_ITEM_AUTOMATION_KEY,
} from "./constants";
import {
  applyPhaseSnapshot,
  computeTargetPhase,
  findAutomation,
  getPhaseData,
  readAutomations,
  type SnapshotItem,
} from "./phaseSnapshot";
import type { PhaseRequest, PhaseSwitchResult } from "./types";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function waitForPhase(
  automationId: string,
  targetPhase: number,
  timeoutMs: number,
): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const metadata = await OBR.scene.getMetadata();
    const automation = findAutomation(readAutomations(metadata), automationId);
    if (automation?.currentPhase === targetPhase) return true;
    await sleep(60);
  }
  return false;
}

/**
 * Switch the *live* phase of a Phases Automated automation without writing to
 * any phase snapshot.
 *
 * Phases Automated stores:
 *   - live state + phase definitions in scene metadata
 *     (com.phases-automated/automations)
 *   - per-phase snapshots on each token
 *     (com.phases-automated/phase1, phase2, ...)
 *
 * We update only `currentPhase` in the live metadata, then copy the already
 * stored snapshot onto the tokens. We never call Phases Automated's
 * setPhaseData/changePhase helpers because those can initialise or update a
 * phase snapshot. This keeps every phase save untouched.
 */
export async function switchPhaseSafely(
  request: PhaseRequest,
): Promise<PhaseSwitchResult> {
  try {
    if (!(await OBR.scene.isReady())) {
      return { ok: false, reason: "no-scene", message: "当前没有已打开的场景。" };
    }

    const metadata = await OBR.scene.getMetadata();
    const automations = readAutomations(metadata);
    const automation = findAutomation(automations, request.automationId);
    if (!automation) {
      return {
        ok: false,
        reason: "missing-automation",
        message: "Phases Automated 中找不到所选阶段组（可能已被删除）。",
      };
    }

    const from = automation.currentPhase;
    const to = computeTargetPhase(
      from,
      automation.totalPhases,
      request.mode,
      request.phase,
    );
    if (!Number.isInteger(to) || to < 1 || to > automation.totalPhases) {
      return {
        ok: false,
        reason: "invalid-target",
        message: "目标阶段超出该阶段组的范围。",
      };
    }

    const items = await OBR.scene.items.getItems(
      (item) => item.metadata[PHASE_ITEM_AUTOMATION_KEY] === automation.id,
    );

    // Safety preflight for an edge case in Phases Automated 1.3.x: an image
    // token with a null imageData snapshot can cause its change watcher to
    // write current token state into the phase save. Refuse that transition
    // instead of risking a phase archive.
    if (automation.properties.includes("IMAGE_URL")) {
      for (const item of items) {
        const snapshot = item as unknown as SnapshotItem;
        const phaseData = getPhaseData(snapshot, to);
        if (!phaseData || item.type !== "IMAGE") continue;

        if (phaseData.imageData === null) {
          return {
            ok: false,
            reason: "invalid-target",
            message:
              "目标阶段的图像快照为空；为避免写入阶段存档，已取消切换。请先在 Phases Automated 中补全该阶段。",
          };
        }

        if (phaseData.imageData !== undefined) {
          const content = phaseData.imageData?.content;
          const grid = phaseData.imageData?.grid;
          if (
            !isRecord(content) ||
            typeof content.url !== "string" ||
            typeof content.width !== "number" ||
            !Number.isFinite(content.width) ||
            typeof content.height !== "number" ||
            !Number.isFinite(content.height) ||
            typeof content.mime !== "string" ||
            !isRecord(grid) ||
            typeof grid.dpi !== "number" ||
            !Number.isFinite(grid.dpi) ||
            !isRecord(grid.offset) ||
            typeof grid.offset.x !== "number" ||
            !Number.isFinite(grid.offset.x) ||
            typeof grid.offset.y !== "number" ||
            !Number.isFinite(grid.offset.y)
          ) {
            return {
              ok: false,
              reason: "invalid-target",
              message:
                "目标阶段的图像快照格式异常；为避免写入阶段存档，已取消切换。",
            };
          }
        }
      }
    }

    if (from !== to) {
      // Clone the raw array so unknown/future Phases Automated fields survive.
      const rawList = metadata[PHASE_AUTOMATIONS_KEY];
      if (!Array.isArray(rawList)) {
        return {
          ok: false,
          reason: "not-installed",
          message: "没有检测到 Phases Automated 的阶段数据。",
        };
      }
      const nextList = structuredClone(rawList);
      const rawAutomation = nextList.find(
        (value) => isRecord(value) && value.id === automation.id,
      );
      if (!isRecord(rawAutomation)) {
        return {
          ok: false,
          reason: "missing-automation",
          message: "Phases Automated 阶段组数据异常。",
        };
      }

      // Only the live currentPhase changes. All phase definitions and
      // unknown fields are written back byte-for-byte.
      rawAutomation.currentPhase = to;
      await OBR.scene.setMetadata({ [PHASE_AUTOMATIONS_KEY]: nextList });

      // Wait for Phases Automated to observe the new currentPhase before
      // touching tokens. Otherwise its onChange handler could mistake our
      // token updates for user edits and write them into the old snapshot.
      const observed = await waitForPhase(automation.id, to, 1100);
      if (!observed) {
        return {
          ok: false,
          reason: "timeout",
          message:
            "阶段组没有及时响应；为避免写入阶段存档，已停止套用快照。",
        };
      }
      // Give the extension's metadata handler one extra frame to settle.
      await sleep(150);
    }

    // Re-fetch after the metadata round-trip so a concurrent map change cannot
    // be overwritten with a stale pre-switch item snapshot.
    const targetItems = await OBR.scene.items.getItems(
      (item) => item.metadata[PHASE_ITEM_AUTOMATION_KEY] === automation.id,
    );
    let appliedItems = 0;
    let skippedItems = 0;

    if (targetItems.length > 0) {
      await OBR.scene.items.updateItems(targetItems, (drafts) => {
        for (const draft of drafts) {
          const snapshot = draft as unknown as SnapshotItem;
          const phaseData = getPhaseData(snapshot, to);
          if (!phaseData) {
            skippedItems += 1;
            continue;
          }
          const applied = applyPhaseSnapshot(
            snapshot,
            phaseData,
            automation.properties,
          );
          if (applied > 0) appliedItems += 1;
          else skippedItems += 1;
        }
      });
    }

    return {
      ok: true,
      automationName: automation.name,
      from,
      to,
      appliedItems,
      skippedItems,
    };
  } catch (error) {
    console.error("[whiteflash] phase switch failed", error);
    return {
      ok: false,
      reason: "error",
      message: error instanceof Error ? error.message : "未知错误。",
    };
  }
}
