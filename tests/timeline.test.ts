import { describe, expect, it } from "vitest";
import { MAX_DURATION_MS, MIN_DURATION_MS } from "../src/lib/constants";
import { createTimeline } from "../src/lib/timeline";

describe("createTimeline", () => {
  it("keeps in + hold + out equal to the requested duration", () => {
    for (const duration of [600, 900, 1400, 3000, 8000]) {
      const timeline = createTimeline(duration, 50);
      expect(timeline.inMs + timeline.holdMs + timeline.outMs).toBe(
        timeline.durationMs,
      );
      expect(timeline.durationMs).toBe(duration);
    }
  });

  it("clamps durations to the supported range", () => {
    expect(createTimeline(100, 50).durationMs).toBe(MIN_DURATION_MS);
    expect(createTimeline(99_999, 50).durationMs).toBe(MAX_DURATION_MS);
  });

  it("keeps the phase switch inside the fully white hold window", () => {
    for (const percent of [0, 10, 50, 90, 100]) {
      const timeline = createTimeline(1400, percent);
      expect(timeline.switchAtMs).toBeGreaterThanOrEqual(timeline.inMs);
      expect(timeline.switchAtMs).toBeLessThanOrEqual(
        timeline.inMs + timeline.holdMs,
      );
    }
  });

  it("moves the switch earlier for a lower percentage", () => {
    const early = createTimeline(2000, 20);
    const late = createTimeline(2000, 80);
    expect(early.switchAtMs).toBeLessThan(late.switchAtMs);
  });
});
