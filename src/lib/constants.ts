export const PLUGIN_NAME = "白闪转场 · 符卡展开";
export const PLUGIN_ID = "com.fukadai.whiteflash";

export const BROADCAST_CHANNEL = `${PLUGIN_ID}/flash`;
export const BUS_CHANNEL = `${PLUGIN_ID}/bus`;
export const OVERLAY_EVENT_CHANNEL = `${PLUGIN_ID}/overlay-events`;

export const MODAL_ID = `${PLUGIN_ID}/overlay`;
export const SFX_PATH = "/sfx/spellcard-unfold.wav";

export const SETTINGS_KEY = `${PLUGIN_ID}/settings/v1`;

/** Phases Automated stores its live automation state (including currentPhase) here. */
export const PHASE_AUTOMATIONS_KEY = "com.phases-automated/automations";

/** Phases Automated stores an automation id on each token here. */
export const PHASE_ITEM_AUTOMATION_KEY = "com.phases-automated/automationId";

/** Phase snapshots are stored as com.phases-automated/phase1, phase2, ... */
export const phaseMetadataKey = (phase: number) =>
  `com.phases-automated/phase${phase}`;

export const MIN_DURATION_MS = 600;
export const MAX_DURATION_MS = 8000;
