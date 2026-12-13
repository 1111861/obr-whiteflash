import { describe, expect, it } from "vitest";
import { normalizeConfig } from "../src/lib/config";
import { MAX_DURATION_MS, MIN_DURATION_MS } from "../src/lib/constants";

const base = {
  durationMs: 1400,
  volume: 0.8,
  soundEnabled: true,
  switchPercent: 50,
  phase: null,
};

describe("normalizeConfig", () => {
  it("accepts a well-formed trigger", () => {
    const config = normalizeConfig({
      ...base,
      sessionId: "session-1",
      phase: { automationId: "abc", mode: "specific", phase: 3 },
    });
    expect(config).not.toBeNull();
    expect(config?.sessionId).toBe("session-1");
    expect(config?.phase).toEqual({
      automationId: "abc",
      mode: "specific",
      phase: 3,
    });
  });

  it("clamps unsafe numbers", () => {
    const config = normalizeConfig({
      ...base,
      durationMs: 1,
      volume: 4,
      switchPercent: -10,
    });
    expect(config?.durationMs).toBe(MIN_DURATION_MS);
    expect(config?.volume).toBe(1);
    expect(config?.switchPercent).toBe(0);

    const long = normalizeConfig({ ...base, durationMs: 999_999 });
    expect(long?.durationMs).toBe(MAX_DURATION_MS);
  });

  it("drops an invalid phase request but still allows the flash", () => {
    const config = normalizeConfig({
      ...base,
      phase: { automationId: "", mode: "specific", phase: 1 },
    });
    expect(config).not.toBeNull();
    expect(config?.phase).toBeNull();
  });

  it("truncates session ids and rejects non-objects", () => {
    const config = normalizeConfig({ ...base, sessionId: "x".repeat(500) });
    expect(config?.sessionId).toHaveLength(100);
    expect(normalizeConfig(null)).toBeNull();
    expect(normalizeConfig({ durationMs: "nope" })).toBeNull();
  });
});
