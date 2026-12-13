import OBR from "@owlbear-rodeo/sdk";
import { OVERLAY_EVENT_CHANNEL, SFX_PATH } from "./lib/constants";

const params = new URLSearchParams(window.location.search);
const sessionId = params.get("session") ?? "";
const modalId = params.get("modalId") ?? "";
const soundEnabled = params.get("sound") !== "0";

function numberParam(name: string, fallback: number): number {
  const value = Number(params.get(name));
  return Number.isFinite(value) ? value : fallback;
}

const durationMs = Math.max(400, Math.round(numberParam("duration", 1400)));
const inMs = Math.max(0, Math.round(numberParam("in", 160)));
const holdMs = Math.max(0, Math.round(numberParam("hold", 600)));
const outMs = Math.max(0, Math.round(numberParam("out", 700)));
const switchAtMs = Math.max(
  inMs,
  Math.min(inMs + holdMs, Math.round(numberParam("switchAt", inMs + holdMs / 2))),
);
const volume = Math.min(1, Math.max(0, numberParam("volume", 0.8)));

const flashElement = document.getElementById("flash");
if (!flashElement) throw new Error("Missing #flash element");
const flash: HTMLElement = flashElement;

let overlayBus: BroadcastChannel | null = null;
let audio: HTMLAudioElement | null = null;
let faded = false;
let audioDone = !soundEnabled;
let finished = false;
let maxTimer: number | undefined;

function post(type: "ready" | "switch" | "done"): void {
  overlayBus?.postMessage({ type, sessionId });
}

function closeModal(): void {
  if (!modalId) return;
  let attempts = 0;
  const tryClose = async () => {
    try {
      await OBR.modal.close(modalId);
    } catch {
      attempts += 1;
      if (attempts < 5) window.setTimeout(tryClose, 180);
    }
  };
  void tryClose();
}

function tryFinish(): void {
  if (finished || !faded || !audioDone) return;
  finished = true;
  if (maxTimer !== undefined) window.clearTimeout(maxTimer);
  post("done");
  // Closing the modal tears down this iframe, so do it only after the visual
  // fade is complete and the sound effect has ended.
  window.setTimeout(closeModal, 80);
}

function markAudioDone(): void {
  audioDone = true;
  tryFinish();
}

function startSound(): void {
  if (!soundEnabled) {
    markAudioDone();
    return;
  }

  audio = new Audio(SFX_PATH);
  audio.preload = "auto";
  audio.volume = volume;
  audio.addEventListener("ended", markAudioDone, { once: true });
  audio.addEventListener("error", markAudioDone, { once: true });

  const playPromise = audio.play();
  if (playPromise) {
    playPromise.catch((error: unknown) => {
      // Autoplay is granted through the manifest's "autoplay" permission, but
      // a browser policy can still refuse it. The visual transition must never
      // get stuck because of audio, so fail open.
      console.warn("[whiteflash] audio could not start", error);
      markAudioDone();
    });
  }

  // Safety net for a media element that never emits ended/error.
  window.setTimeout(() => {
    if (!audioDone) {
      console.warn("[whiteflash] audio watchdog fired");
      markAudioDone();
    }
  }, 10_000);
}

function start(): void {
  if (typeof BroadcastChannel !== "undefined") {
    overlayBus = new BroadcastChannel(OVERLAY_EVENT_CHANNEL);
    post("ready");
  }

  // Start from fully transparent, force a style flush, then ramp to white.
  flash.style.transition = "none";
  flash.style.opacity = "0";
  void flash.offsetWidth;
  flash.style.transition = `opacity ${inMs}ms cubic-bezier(.2,.7,.2,1)`;
  flash.style.opacity = "1";

  // This is the moment the screen is white enough to hide a scene change.
  window.setTimeout(() => post("switch"), switchAtMs);

  window.setTimeout(() => {
    flash.style.transition = `opacity ${outMs}ms cubic-bezier(.4,0,.2,1)`;
    flash.style.opacity = "0";
  }, inMs + holdMs);

  window.setTimeout(() => {
    faded = true;
    flash.style.display = "none";
    tryFinish();
  }, inMs + holdMs + outMs);

  startSound();

  // Hard watchdog: never leave a transparent full-screen modal behind.
  maxTimer = window.setTimeout(() => {
    faded = true;
    audioDone = true;
    flash.style.display = "none";
    tryFinish();
  }, Math.max(durationMs + 9000, 12_000));
}

// A modal can be opened before the SDK handshake completes; defer one frame
// so the first paint is already transparent white.
if (document.readyState === "complete") {
  window.requestAnimationFrame(start);
} else {
  window.addEventListener("load", () => window.requestAnimationFrame(start), {
    once: true,
  });
}
