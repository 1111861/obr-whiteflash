import { describe, expect, it } from "vitest";
import {
  applyPhaseSnapshot,
  computeTargetPhase,
  getPhaseData,
  readAutomations,
  type SnapshotItem,
} from "../src/lib/phaseSnapshot";
import type { PhaseData } from "../src/lib/types";

function makeItem(): SnapshotItem {
  return {
    type: "IMAGE",
    position: { x: 100, y: 200 },
    scale: { x: 1, y: 1 },
    rotation: 0,
    visible: true,
    locked: false,
    image: { url: "https://example.test/a.png" },
    grid: { dpi: 150, offset: { x: 0, y: 0 } },
    metadata: {
      "com.phases-automated/automationId": "group-1",
      "com.phases-automated/phase1": { visible: true },
      "com.phases-automated/phase2": { visible: false },
    },
  };
}

describe("phase snapshot helpers", () => {
  it("advances and wraps the current phase", () => {
    expect(computeTargetPhase(1, 4, "next", 1)).toBe(2);
    expect(computeTargetPhase(4, 4, "next", 1)).toBe(1);
  });

  it("clamps a specific target", () => {
    expect(computeTargetPhase(2, 4, "specific", 99)).toBe(4);
    expect(computeTargetPhase(2, 4, "specific", 0)).toBe(1);
    expect(computeTargetPhase(2, 4, "specific", Number.NaN)).toBe(2);
  });

  it("applies a snapshot without touching phase metadata", () => {
    const item = makeItem();
    const before = structuredClone(item.metadata);
    const snapshot: PhaseData = {
      position: { x: 300, y: 400 },
      scale: { x: 2, y: 2 },
      rotation: 45,
      visible: false,
      locked: true,
    };

    const applied = applyPhaseSnapshot(item, snapshot, [
      "POSITION",
      "SCALE",
      "ROTATION",
      "VISIBLE",
      "LOCKED",
    ]);

    expect(applied).toBe(5);
    expect(item.position).toEqual({ x: 300, y: 400 });
    expect(item.scale).toEqual({ x: 2, y: 2 });
    expect(item.rotation).toBe(45);
    expect(item.visible).toBe(false);
    expect(item.locked).toBe(true);
    // The archive itself must remain byte-for-byte unchanged.
    expect(item.metadata).toEqual(before);
  });

  it("copies image data only for image tokens", () => {
    const item = makeItem();
    const before = structuredClone(item.metadata);
    const applied = applyPhaseSnapshot(
      item,
      {
        imageData: {
          content: {
            url: "https://example.test/b.png",
            width: 100,
            height: 200,
            mime: "image/png",
          },
          grid: { dpi: 150, offset: { x: 0, y: 0 } },
        },
      },
      ["IMAGE_URL"],
    );

    expect(applied).toBe(1);
    expect(item.image?.url).toBe("https://example.test/b.png");
    expect(item.metadata).toEqual(before);
  });

  it("reads only valid automations", () => {
    const automations = readAutomations({
      "com.phases-automated/automations": [
        {
          id: "a",
          name: "Boss",
          currentPhase: 1,
          totalPhases: 3,
          properties: ["VISIBLE"],
        },
        { id: 2, name: "bad" },
      ],
    });
    expect(automations).toHaveLength(1);
    expect(automations[0].name).toBe("Boss");
  });

  it("reads a phase snapshot by phase number", () => {
    const item = makeItem();
    expect(getPhaseData(item, 2)).toEqual({ visible: false });
    expect(getPhaseData(item, 99)).toBeNull();
  });
});
