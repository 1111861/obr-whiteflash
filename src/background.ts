import OBR from "@owlbear-rodeo/sdk";
import {
  BROADCAST_CHANNEL,
  BUS_CHANNEL,
  MODAL_ID,
  OVERLAY_EVENT_CHANNEL,
} from "./lib/constants";
import { normalizeConfig } from "./lib/config";
import { switchPhaseSafely } from "./lib/phaseAutomation";
import { createTimeline } from "./lib/timeline";
import type {
  BusCommand,
  OverlayEvent,
  TransitionTimeline,
  TriggerConfig,
} from "./lib/types";

interface ActiveTransition {
  sessionId: string;
  modalId: string;
  config: TriggerConfig;
  timeline: TransitionTimeline;
  phaseStarted: boolean;
  phaseFallback?: number;
  closeFallback?: number;
}

let role: "GM" | "PLAYER" = "PLAYER";
let gmConnections = new Set<string>();
let active: ActiveTransition | null = null;
let currentModalId: string | null = null;
let bus: BroadcastChannel | null = null;
let overlayBus: BroadcastChannel | null = null;
let unsubscribeBroadcast: (() => void) | null = null;
let started = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clearTimer(timer: number | undefined): void {
  if (timer !== undefined) window.clearTimeout(timer);
}

function modalIdFor(sessionId: string): string {
  return `${MODAL_ID}/${sessionId}`;
}

function buildOverlayUrl(
  config: TriggerConfig,
  timeline: TransitionTimeline,
  modalId: string,
): string {
  const url = new URL("overlay.html", window.location.href);
  url.search = new URLSearchParams({
    session: config.sessionId,
    duration: String(timeline.durationMs),
    in: String(timeline.inMs),
    hold: String(timeline.holdMs),
    out: String(timeline.outMs),
    switchAt: String(timeline.switchAtMs),
    volume: String(Math.round(config.volume * 1000) / 1000),
    sound: config.soundEnabled ? "1" : "0",
    modalId,
  }).toString();
  return url.toString();
}

async function closeOverlay(modalId: string | null = currentModalId): Promise<void> {
  if (!modalId) return;
  try {
    await OBR.modal.close(modalId);
  } catch {
    // Closing a modal that is not open is a no-op for our purposes.
  } finally {
    if (currentModalId === modalId) currentModalId = null;
  }
}

function clearActiveTimers(current: ActiveTransition): void {
  clearTimer(current.phaseFallback);
  clearTimer(current.closeFallback);
}

function cancelActive(): void {
  if (active) clearActiveTimers(active);
  active = null;
}

async function openOverlay(
  config: TriggerConfig,
  timeline: TransitionTimeline,
): Promise<ActiveTransition | null> {
  const modalId = modalIdFor(config.sessionId);
  try {
    await closeOverlay(currentModalId);
    await OBR.modal.open({
      id: modalId,
      url: buildOverlayUrl(config, timeline, modalId),
      fullScreen: true,
      hideBackdrop: true,
      hidePaper: true,
      // The flash is purely visual: never steal a click or a drag from the map.
      disablePointerEvents: true,
    });
    currentModalId = modalId;
    return {
      sessionId: config.sessionId,
      modalId,
      config,
      timeline,
      phaseStarted: true,
    };
  } catch (error) {
    console.error("[whiteflash] could not open overlay modal", error);
    void OBR.notification
      .show("白闪转场：无法打开全屏遮罩，请刷新页面后重试。", "ERROR")
      .catch(() => undefined);
    return null;
  }
}

async function performPhaseSwitch(sessionId: string): Promise<void> {
  const current = active;
  if (!current || current.sessionId !== sessionId) return;
  if (current.phaseStarted) return;
  current.phaseStarted = true;
  clearTimer(current.phaseFallback);
  current.phaseFallback = undefined;

  if (!current.config.phase) return;

  const result = await switchPhaseSafely(current.config.phase);
  if (result.ok) {
    console.info(
      `[whiteflash] phase ${result.from} → ${result.to} (${result.automationName}), ` +
        `applied ${result.appliedItems}, skipped ${result.skippedItems}`,
    );
    return;
  }

  console.warn("[whiteflash] phase switch failed:", result.reason, result.message);
  void OBR.notification
    .show(`白闪转场：阶段切换失败 — ${result.message}`, "WARNING")
    .catch(() => undefined);
}

async function startTransition(
  config: TriggerConfig,
  options: { preview: boolean },
): Promise<void> {
  cancelActive();

  // A preview never changes phases and never leaves this client.
  const effectiveConfig: TriggerConfig = options.preview
    ? { ...config, phase: null }
    : config;
  const timeline = createTimeline(
    effectiveConfig.durationMs,
    effectiveConfig.switchPercent,
  );

  const opened = await openOverlay(effectiveConfig, timeline);
  if (!opened) return;
  const current = opened;
  current.phaseStarted = options.preview || !effectiveConfig.phase;
  active = current;

  if (!options.preview) {
    try {
      // Ephemeral and small. REMOTE is explicit so the sender does not flash
      // twice; startTransition already handles the local overlay.
      await OBR.broadcast.sendMessage(
        BROADCAST_CHANNEL,
        { type: "flash", config: effectiveConfig },
        { destination: "REMOTE" },
      );
    } catch (error) {
      console.error("[whiteflash] broadcast failed", error);
      void OBR.notification
        .show("白闪转场：广播失败，其他玩家可能看不到转场。", "WARNING")
        .catch(() => undefined);
    }
  }

  if (effectiveConfig.phase && !options.preview) {
    // Safety net: if the overlay page's "white peak" event is ever lost, the
    // phase still changes during (or just after) the transition.
    current.phaseFallback = window.setTimeout(() => {
      void performPhaseSwitch(current.sessionId);
    }, timeline.switchAtMs + 1800);
  }

  // Fallback cleanup for a stuck/transparent overlay. The overlay normally
  // closes itself as soon as the fade and sound effect have finished.
  current.closeFallback = window.setTimeout(() => {
    if (active === current) active = null;
    // Use this transition's unique modal id: a newer transition may already
    // own the screen, and must not be closed by this old cleanup timer.
    void closeOverlay(current.modalId);
  }, Math.max(12_000, timeline.durationMs + 8_000));
}

function handleBusCommand(event: MessageEvent): void {
  if (!isRecord(event.data)) return;
  if (event.data.type === "ping") {
    bus?.postMessage({ type: "pong" });
    return;
  }
  if (role !== "GM") return;
  const command = event.data as BusCommand;
  if (command.type !== "trigger" && command.type !== "preview") return;

  const config = normalizeConfig(command.config);
  if (!config) return;
  void startTransition(config, { preview: command.type === "preview" });
}

function handleBroadcast(event: {
  data: unknown;
  connectionId: string;
}): void {
  void handleBroadcastAsync(event);
}

async function handleBroadcastAsync(event: {
  data: unknown;
  connectionId: string;
}): Promise<void> {
  // Only a real GM's connection may make every player flash. A player cannot
  // forge another connection's id through the broadcast API.
  if (!gmConnections.has(event.connectionId)) {
    await refreshGmConnections();
    if (!gmConnections.has(event.connectionId)) {
      console.warn(
        "[whiteflash] ignored flash from a non-GM connection",
        event.connectionId,
      );
      return;
    }
  }
  if (!isRecord(event.data) || event.data.type !== "flash") return;
  const config = normalizeConfig(event.data.config);
  if (!config) return;

  // Defensive: if a local copy ever arrives, do not run the transition twice.
  if (active?.sessionId === config.sessionId) return;

  cancelActive();
  const timeline = createTimeline(config.durationMs, config.switchPercent);
  const opened = await openOverlay(config, timeline);
  if (!opened) return;
  const current = opened;
  // Players can never change phases. Only the GM's local overlay event
  // is allowed to call performPhaseSwitch.
  current.phaseStarted = true;
  active = current;
  current.closeFallback = window.setTimeout(() => {
    if (active === current) active = null;
    // Use this transition's unique modal id: a newer transition may already
    // own the screen, and must not be closed by this old cleanup timer.
    void closeOverlay(current.modalId);
  }, Math.max(12_000, timeline.durationMs + 8_000));
}

function handleOverlayEvent(event: MessageEvent): void {
  if (!isRecord(event.data)) return;
  const data = event.data as OverlayEvent;
  if (typeof data.sessionId !== "string") return;
  if (!active || active.sessionId !== data.sessionId) return;

  if (data.type === "switch") {
    if (role === "GM") void performPhaseSwitch(data.sessionId);
    return;
  }

  if (data.type === "done") {
    const current = active;
    clearTimer(current.phaseFallback);
    current.phaseFallback = undefined;
    active = null;
    // The overlay page normally closes itself. Close here as well using the
    // unique modal id so a failed self-close can never leave a full-screen
    // transparent modal behind.
    void closeOverlay(current.modalId);
  }
}

async function refreshGmConnections(): Promise<void> {
  try {
    const players = await OBR.party.getPlayers();
    gmConnections = new Set(
      players
        .filter((player) => player.role === "GM")
        .map((player) => player.connectionId),
    );
  } catch {
    gmConnections = new Set();
  }
}

async function init(): Promise<void> {
  try {
    role = await OBR.player.getRole();
  } catch {
    role = "PLAYER";
  }

  // Keep the role current if the GM hands over or reloads into a player seat.
  OBR.player.onChange((player) => {
    role = player.role;
  });

  await refreshGmConnections();
  OBR.party.onChange((players) => {
    gmConnections = new Set(
      players
        .filter((player) => player.role === "GM")
        .map((player) => player.connectionId),
    );
  });

  if (typeof BroadcastChannel !== "undefined") {
    bus = new BroadcastChannel(BUS_CHANNEL);
    bus.addEventListener("message", handleBusCommand);
    overlayBus = new BroadcastChannel(OVERLAY_EVENT_CHANNEL);
    overlayBus.addEventListener("message", handleOverlayEvent);
  }

  unsubscribeBroadcast = OBR.broadcast.onMessage(
    BROADCAST_CHANNEL,
    handleBroadcast,
  );

  window.addEventListener("pagehide", () => {
    bus?.close();
    overlayBus?.close();
    unsubscribeBroadcast?.();
  });

  console.info(`[whiteflash] background ready as ${role}`);
}

function start(): void {
  if (started) return;
  started = true;
  void init();
}

// The background iframe can load before or after the SDK handshake.
if (OBR.isReady) start();
else OBR.onReady(start);
