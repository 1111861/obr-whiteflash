import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  const phase1 = { visible: true };
  const phase2 = { visible: false };
  return {
    metadata: {
      "com.phases-automated/automations": [
        {
          id: "group-1",
          name: "Boss",
          currentPhase: 1,
          totalPhases: 3,
          properties: ["VISIBLE"],
          futureField: "keep-me",
        },
      ],
    } as Record<string, unknown>,
    phase1,
    phase2,
    items: [
      {
        id: "token-1",
        type: "IMAGE",
        position: { x: 0, y: 0 },
        scale: { x: 1, y: 1 },
        rotation: 0,
        visible: true,
        locked: false,
        image: { url: "https://example.test/a.png" },
        grid: { dpi: 150, offset: { x: 0, y: 0 } },
        metadata: {
          "com.phases-automated/automationId": "group-1",
          "com.phases-automated/phase1": phase1,
          "com.phases-automated/phase2": phase2,
        } as Record<string, unknown>,
      },
    ],
  };
});

vi.mock("@owlbear-rodeo/sdk", () => {
  return {
    default: {
      scene: {
        isReady: async () => true,
        getMetadata: async () => structuredClone(state.metadata),
        setMetadata: async (update: Record<string, unknown>) => {
          state.metadata = {
            ...state.metadata,
            ...structuredClone(update),
          };
        },
        items: {
          getItems: async (filter?: (item: unknown) => boolean) => {
            const items = structuredClone(state.items);
            return filter ? items.filter(filter) : items;
          },
          updateItems: async (
            items: unknown[],
            update: (drafts: unknown[]) => void,
          ) => {
            const drafts = structuredClone(items);
            update(drafts);
            for (const draft of drafts) {
              const index = state.items.findIndex(
                (item) => item.id === (draft as { id: string }).id,
              );
              if (index >= 0) state.items[index] = draft as (typeof state.items)[number];
            }
          },
        },
      },
    },
  };
});

import { switchPhaseSafely } from "../src/lib/phaseAutomation";

describe("switchPhaseSafely", () => {
  beforeEach(() => {
    state.metadata = {
      "com.phases-automated/automations": [
        {
          id: "group-1",
          name: "Boss",
          currentPhase: 1,
          totalPhases: 3,
          properties: ["VISIBLE"],
          futureField: "keep-me",
        },
      ],
    };
    state.items[0].visible = true;
    state.items[0].metadata = {
      "com.phases-automated/automationId": "group-1",
      "com.phases-automated/phase1": { visible: true },
      "com.phases-automated/phase2": { visible: false },
    };
  });

  it("changes only the live phase and copies the stored snapshot", async () => {
    const beforeMetadata = structuredClone(state.metadata);
    const result = await switchPhaseSafely({
      automationId: "group-1",
      mode: "next",
      phase: 1,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.from).toBe(1);
    expect(result.to).toBe(2);

    const automations = state.metadata[
      "com.phases-automated/automations"
    ] as Array<Record<string, unknown>>;
    expect(automations[0].currentPhase).toBe(2);
    expect(automations[0].futureField).toBe("keep-me");

    // The phase snapshot objects must be untouched.
    expect(
      (beforeMetadata["com.phases-automated/automations"] as Array<Record<string, unknown>>)[0]
        .currentPhase,
    ).toBe(1);
    expect(state.items[0].metadata).toEqual({
      "com.phases-automated/automationId": "group-1",
      "com.phases-automated/phase1": { visible: true },
      "com.phases-automated/phase2": { visible: false },
    });
    expect(state.items[0].visible).toBe(false);
  });

  it("supports a specific target phase", async () => {
    const result = await switchPhaseSafely({
      automationId: "group-1",
      mode: "specific",
      phase: 3,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.to).toBe(3);
    const automations = state.metadata[
      "com.phases-automated/automations"
    ] as Array<Record<string, unknown>>;
    expect(automations[0].currentPhase).toBe(3);
  });

  it("refuses a null image snapshot instead of risking an archive write", async () => {
    const automations = state.metadata[
      "com.phases-automated/automations"
    ] as Array<Record<string, unknown>>;
    automations[0].properties = ["VISIBLE", "IMAGE_URL"];
    state.items[0].metadata["com.phases-automated/phase2"] = {
      visible: false,
      imageData: null,
    };

    const result = await switchPhaseSafely({
      automationId: "group-1",
      mode: "next",
      phase: 1,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid-target");
    expect(automations[0].currentPhase).toBe(1);
    expect(state.items[0].visible).toBe(true);
  });

  it("returns a typed failure for a missing automation", async () => {
    const result = await switchPhaseSafely({
      automationId: "missing",
      mode: "next",
      phase: 1,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("missing-automation");
  });
});
