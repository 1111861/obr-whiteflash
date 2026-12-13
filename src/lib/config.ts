import {
  MAX_DURATION_MS,
  MIN_DURATION_MS,
} from "./constants";
import { clamp } from "./timeline";
import type { PhaseRequest, TriggerConfig } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function newSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizePhase(raw: unknown): PhaseRequest | null {
  if (!isRecord(raw)) return null;
  const automationId =
    typeof raw.automationId === "string" ? raw.automationId.trim() : "";
  if (!automationId || automationId.length > 200) return null;
  const phase = Number(raw.phase);
  if (!Number.isFinite(phase)) return null;
  return {
    automationId,
    mode: raw.mode === "specific" ? "specific" : "next",
    phase: Math.max(1, Math.min(999, Math.round(phase))),
  };
}

/**
 * Treat every inbound broadcast as untrusted input. A malformed message must
 * never be able to freeze a player's UI or open an arbitrary URL.
 */
export function normalizeConfig(raw: unknown): TriggerConfig | null {
  if (!isRecord(raw)) return null;

  const duration = Number(raw.durationMs);
  if (!Number.isFinite(duration)) return null;

  const volume = Number(raw.volume);
  const switchPercent = Number(raw.switchPercent);
  const sessionId =
    typeof raw.sessionId === "string" && raw.sessionId.length > 0
      ? raw.sessionId.slice(0, 100)
      : newSessionId();

  return {
    sessionId,
    durationMs: clamp(Math.round(duration), MIN_DURATION_MS, MAX_DURATION_MS),
    volume: Number.isFinite(volume) ? clamp(volume, 0, 1) : 0.8,
    soundEnabled:
      typeof raw.soundEnabled === "boolean" ? raw.soundEnabled : true,
    switchPercent: Number.isFinite(switchPercent)
      ? clamp(switchPercent, 0, 100)
      : 30,
    phase: normalizePhase(raw.phase),
  };
}
