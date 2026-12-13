import { MAX_DURATION_MS, MIN_DURATION_MS } from "./constants";
import type { TransitionTimeline } from "./types";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Build a white-flash timeline:
 *
 *   opacity 0 ──ramp up──▶ 1 ──hold──▶ 1 ──fade──▶ 0
 *               inMs          holdMs        outMs
 *
 * The phase switch is kept inside the fully-white hold window so a slow or
 * busy client still has a white screen when token state changes.
 */
export function createTimeline(
  durationMs: number,
  switchPercent = 30,
): TransitionTimeline {
  const duration = clamp(Math.round(durationMs), MIN_DURATION_MS, MAX_DURATION_MS);

  // A short ramp-in makes the flash feel intentional rather than a hard cut.
  // The long ramp-out acts as the actual scene reveal.
  const inMs = clamp(Math.round(duration * 0.12), 80, 260);
  const outMs = clamp(
    Math.round(duration * 0.52),
    180,
    Math.max(180, duration - inMs - 60),
  );
  const holdMs = Math.max(60, duration - inMs - outMs);

  const percent = clamp(Number.isFinite(switchPercent) ? switchPercent : 50, 0, 100);
  const switchAtMs = clamp(
    Math.round((duration * percent) / 100),
    inMs,
    inMs + holdMs,
  );

  return {
    durationMs: inMs + holdMs + outMs,
    inMs,
    holdMs,
    outMs,
    switchAtMs,
  };
}
