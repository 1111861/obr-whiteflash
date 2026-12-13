export type PhaseTargetMode = "next" | "specific";

export interface PhaseRequest {
  automationId: string;
  mode: PhaseTargetMode;
  /** Only used when mode is "specific". */
  phase: number;
}

export interface TriggerConfig {
  sessionId: string;
  durationMs: number;
  /** 0..1 */
  volume: number;
  soundEnabled: boolean;
  /** 0..100, percent of the total transition time. */
  switchPercent: number;
  /** null means "flash only". */
  phase: PhaseRequest | null;
}

export interface TransitionTimeline {
  durationMs: number;
  inMs: number;
  holdMs: number;
  outMs: number;
  switchAtMs: number;
}

export interface Automation {
  id: string;
  name: string;
  currentPhase: number;
  totalPhases: number;
  properties: string[];
}

export interface PhaseData {
  position?: { x: number; y: number };
  scale?: { x: number; y: number };
  rotation?: number;
  visible?: boolean;
  locked?: boolean;
  imageUrl?: string | null;
  imageData?: {
    content: {
      url: string;
      width: number;
      height: number;
      mime: string;
    };
    grid: {
      dpi: number;
      offset: { x: number; y: number };
    };
  } | null;
}

export interface Settings {
  durationMs: number;
  volume: number;
  soundEnabled: boolean;
  switchPercent: number;
  phaseEnabled: boolean;
  automationId: string;
  targetMode: PhaseTargetMode;
  targetPhase: number;
}

export type BusCommand =
  | { type: "trigger"; config: TriggerConfig }
  | { type: "preview"; config: TriggerConfig }
  | { type: "ping" }
  | { type: "pong" };

export type OverlayEvent =
  | { type: "ready"; sessionId: string }
  | { type: "switch"; sessionId: string }
  | { type: "done"; sessionId: string };

export type PhaseSwitchResult =
  | {
      ok: true;
      automationName: string;
      from: number;
      to: number;
      appliedItems: number;
      skippedItems: number;
    }
  | {
      ok: false;
      reason:
        | "no-scene"
        | "not-installed"
        | "missing-automation"
        | "invalid-target"
        | "timeout"
        | "error";
      message: string;
    };
