import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from "../src/lib/settings";
import { SETTINGS_KEY } from "../src/lib/constants";

class MemoryStorage implements Storage {
  private data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("settings", () => {
  it("falls back to defaults for garbage", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ durationMs: "x", volume: "x" })).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it("clamps values and validates the target mode", () => {
    const settings = normalizeSettings({
      durationMs: 999_999,
      volume: -2,
      switchPercent: 400,
      targetMode: "invalid",
      targetPhase: -8,
      phaseEnabled: "yes",
    });
    expect(settings.durationMs).toBe(8000);
    expect(settings.volume).toBe(0);
    expect(settings.switchPercent).toBe(100);
    expect(settings.targetMode).toBe("next");
    expect(settings.targetPhase).toBe(1);
    expect(settings.phaseEnabled).toBe(true);
  });

  it("round-trips through storage", () => {
    const storage = new MemoryStorage();
    const value = normalizeSettings({ durationMs: 2200, automationId: "a" });
    saveSettings(value, storage);
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      durationMs: 2200,
      automationId: "a",
    });
    expect(loadSettings(storage)).toMatchObject({
      durationMs: 2200,
      automationId: "a",
    });
  });
});
