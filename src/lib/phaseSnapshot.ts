import { PHASE_AUTOMATIONS_KEY, phaseMetadataKey } from "./constants";
import type { Automation, PhaseData, PhaseTargetMode } from "./types";

export interface SnapshotItem {
  type: string;
  position: { x: number; y: number };
  scale: { x: number; y: number };
  rotation: number;
  visible: boolean;
  locked: boolean;
  image?: { url: string; [key: string]: unknown };
  grid?: unknown;
  metadata: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isVector2(value: unknown): value is { x: number; y: number } {
  return (
    isRecord(value) &&
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    typeof value.y === "number" &&
    Number.isFinite(value.y)
  );
}

export function isAutomation(value: unknown): value is Automation {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.currentPhase === "number" &&
    Number.isFinite(value.currentPhase) &&
    typeof value.totalPhases === "number" &&
    Number.isFinite(value.totalPhases) &&
    value.totalPhases >= 1 &&
    Array.isArray(value.properties) &&
    value.properties.every((property) => typeof property === "string")
  );
}

/** Read only. The caller must clone before changing any automation object. */
export function readAutomations(metadata: unknown): Automation[] {
  if (!isRecord(metadata)) return [];
  const raw = metadata[PHASE_AUTOMATIONS_KEY];
  if (!Array.isArray(raw)) return [];
  return raw.filter(isAutomation);
}

export function findAutomation(
  automations: Automation[],
  id: string,
): Automation | undefined {
  return automations.find((automation) => automation.id === id);
}

export function computeTargetPhase(
  currentPhase: number,
  totalPhases: number,
  mode: PhaseTargetMode,
  requestedPhase: number,
): number {
  const total = Number.isFinite(totalPhases)
    ? Math.max(1, Math.round(totalPhases))
    : 1;
  const current = Number.isFinite(currentPhase)
    ? Math.min(total, Math.max(1, Math.round(currentPhase)))
    : 1;

  if (mode === "specific") {
    return Number.isFinite(requestedPhase)
      ? Math.min(total, Math.max(1, Math.round(requestedPhase)))
      : current;
  }
  return current < total ? current + 1 : 1;
}

export function getPhaseData(
  item: Pick<SnapshotItem, "metadata">,
  phase: number,
): PhaseData | null {
  const raw = item.metadata[phaseMetadataKey(phase)];
  return isRecord(raw) ? (raw as PhaseData) : null;
}

/**
 * Copy an existing phase snapshot onto a token draft.
 *
 * This function deliberately never reads or writes the token's phase metadata.
 * It is the only place where token state is changed by this extension.
 */
export function applyPhaseSnapshot(
  item: SnapshotItem,
  data: PhaseData,
  properties: string[],
): number {
  const applied = new Set<string>();

  if (properties.includes("POSITION") && isVector2(data.position)) {
    item.position = { x: data.position.x, y: data.position.y };
    applied.add("POSITION");
  }
  if (properties.includes("SCALE") && isVector2(data.scale)) {
    item.scale = { x: data.scale.x, y: data.scale.y };
    applied.add("SCALE");
  }
  if (
    properties.includes("ROTATION") &&
    typeof data.rotation === "number" &&
    Number.isFinite(data.rotation)
  ) {
    item.rotation = data.rotation;
    applied.add("ROTATION");
  }
  if (properties.includes("VISIBLE") && typeof data.visible === "boolean") {
    item.visible = data.visible;
    applied.add("VISIBLE");
  }
  if (properties.includes("LOCKED") && typeof data.locked === "boolean") {
    item.locked = data.locked;
    applied.add("LOCKED");
  }

  if (properties.includes("IMAGE_URL") && item.type === "IMAGE" && item.image) {
    // Preserve deprecated image-url snapshots, matching Phases Automated 1.3.x.
    if (typeof data.imageUrl === "string") {
      item.image.url = data.imageUrl;
      applied.add("IMAGE_URL");
    }
    if (
      isRecord(data.imageData) &&
      isRecord(data.imageData.content) &&
      typeof data.imageData.content.url === "string" &&
      isRecord(data.imageData.grid)
    ) {
      item.image = structuredClone(data.imageData.content) as SnapshotItem["image"];
      item.grid = structuredClone(data.imageData.grid);
      applied.add("IMAGE_DATA");
    }
  }

  return applied.size;
}
