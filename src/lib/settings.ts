import {
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  SETTINGS_KEY,
} from "./constants";
import type { Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  durationMs: 1400,
  volume: 0.8,
  soundEnabled: true,
  switchPercent: 30,
  phaseEnabled: true,
  automationId: "",
  targetMode: "next",
  targetPhase: 1,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function normalizeSettings(raw: unknown): Settings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS };

  const duration = Number(raw.durationMs);
  const volume = Number(raw.volume);
  const switchPercent = Number(raw.switchPercent);
  const targetPhase = Number(raw.targetPhase);

  return {
    durationMs: Number.isFinite(duration)
      ? clamp(Math.round(duration), MIN_DURATION_MS, MAX_DURATION_MS)
      : DEFAULT_SETTINGS.durationMs,
    volume: Number.isFinite(volume)
      ? clamp(volume, 0, 1)
      : DEFAULT_SETTINGS.volume,
    soundEnabled:
      typeof raw.soundEnabled === "boolean"
        ? raw.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    switchPercent: Number.isFinite(switchPercent)
      ? clamp(Math.round(switchPercent), 0, 100)
      : DEFAULT_SETTINGS.switchPercent,
    phaseEnabled:
      typeof raw.phaseEnabled === "boolean"
        ? raw.phaseEnabled
        : DEFAULT_SETTINGS.phaseEnabled,
    automationId:
      typeof raw.automationId === "string" ? raw.automationId : "",
    targetMode: raw.targetMode === "specific" ? "specific" : "next",
    targetPhase: Number.isFinite(targetPhase)
      ? Math.max(1, Math.round(targetPhase))
      : DEFAULT_SETTINGS.targetPhase,
  };
}

export function loadSettings(storage?: Storage): Settings {
  let store = storage;
  if (!store) {
    try {
      store = globalThis.localStorage;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  try {
    const raw = store?.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage?: Storage): void {
  let store = storage;
  if (!store) {
    try {
      store = globalThis.localStorage;
    } catch {
      return;
    }
  }
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // A full or disabled localStorage must never break a transition.
  }
}
