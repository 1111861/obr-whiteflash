import OBR from "@owlbear-rodeo/sdk";
import {
  BUS_CHANNEL,
  SFX_PATH,
} from "./lib/constants";
import { newSessionId } from "./lib/config";
import { readAutomations } from "./lib/phaseSnapshot";
import { loadSettings, normalizeSettings, saveSettings } from "./lib/settings";
import type {
  Automation,
  BusCommand,
  PhaseRequest,
  Settings,
  TriggerConfig,
} from "./lib/types";
import "./styles/popover.css";

type Role = "GM" | "PLAYER";
type FeedbackTone = "ok" | "warn" | "error";

const appElement = document.getElementById("app");
if (!appElement) throw new Error("Missing #app");
const app: HTMLElement = appElement;

let role: Role | null = null;
let settings: Settings = loadSettings();
let automations: Automation[] = [];
let sceneReady = false;
let bus: BroadcastChannel | null = null;
let backgroundReady = false;
let pingTimer: number | undefined;
let feedbackTimer: number | undefined;
let busyUntil = 0;
let busSetup = false;
let sceneSubscribed = false;
let starting = false;

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace(/\.0$/, "")}s`;
}

function setSettings(next: Partial<Settings>): void {
  settings = normalizeSettings({ ...settings, ...next });
  saveSettings(settings);
}

function showFeedback(message: string, tone: FeedbackTone = "ok"): void {
  const element = byId<HTMLDivElement>("feedback");
  if (!element) return;
  element.textContent = message;
  element.className = `feedback is-${tone}`;
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    element.textContent = "";
    element.className = "feedback";
  }, 4200);
}

function currentAutomation(): Automation | undefined {
  return automations.find((automation) => automation.id === settings.automationId);
}

function ensureSelection(): void {
  if (automations.length === 0) {
    if (settings.automationId) {
      settings.automationId = "";
      saveSettings(settings);
    }
    return;
  }
  if (!currentAutomation()) {
    settings.automationId = automations[0].id;
    saveSettings(settings);
  }
  const selected = currentAutomation();
  if (selected && settings.targetPhase > selected.totalPhases) {
    settings.targetPhase = selected.totalPhases;
    saveSettings(settings);
  }
}

function syncValues(): void {
  const duration = byId<HTMLInputElement>("duration");
  const durationValue = byId<HTMLOutputElement>("durationValue");
  const volume = byId<HTMLInputElement>("volume");
  const volumeValue = byId<HTMLOutputElement>("volumeValue");
  const soundEnabled = byId<HTMLInputElement>("soundEnabled");
  const phaseEnabled = byId<HTMLInputElement>("phaseEnabled");

  if (duration) duration.value = String(settings.durationMs);
  if (durationValue) durationValue.value = formatSeconds(settings.durationMs);
  if (volume) volume.value = String(Math.round(settings.volume * 100));
  if (volumeValue) volumeValue.value = `${Math.round(settings.volume * 100)}%`;
  if (soundEnabled) soundEnabled.checked = settings.soundEnabled;
  if (phaseEnabled) phaseEnabled.checked = settings.phaseEnabled;
}

function syncPhaseUI(): void {
  ensureSelection();

  const state = byId<HTMLDivElement>("phaseState");
  const stateText = byId<HTMLSpanElement>("phaseStateText");
  const fields = byId<HTMLFieldSetElement>("phaseFields");
  const empty = byId<HTMLDivElement>("phaseEmpty");
  const select = byId<HTMLSelectElement>("automationSelect");
  const summary = byId<HTMLSpanElement>("phaseSummary");
  const phaseSelect = byId<HTMLSelectElement>("targetPhase");
  const specificWrap = byId<HTMLLabelElement>("specificWrap");
  const trigger = byId<HTMLButtonElement>("trigger");
  const preview = byId<HTMLButtonElement>("preview");
  const selected = currentAutomation();

  if (state) {
    state.classList.toggle("is-ok", sceneReady && automations.length > 0);
    state.classList.toggle("is-warn", sceneReady && automations.length === 0);
  }
  if (stateText) {
    stateText.textContent = !sceneReady
      ? "等待场景…"
      : automations.length
        ? `已连接 · ${automations.length} 个阶段组`
        : "未检测到阶段组";
  }

  if (fields) {
    fields.disabled =
      !sceneReady || !settings.phaseEnabled || automations.length === 0;
  }
  if (empty) empty.hidden = !sceneReady || automations.length > 0;
  if (specificWrap) specificWrap.hidden = settings.targetMode !== "specific";

  if (select) {
    select.replaceChildren();
    if (automations.length === 0) {
      select.append(new Option("未检测到阶段组", ""));
    } else {
      for (const automation of automations) {
        select.append(
          new Option(
            `${automation.name} · ${automation.currentPhase}/${automation.totalPhases}`,
            automation.id,
          ),
        );
      }
      select.value = settings.automationId;
    }
  }

  if (summary) {
    summary.textContent = selected
      ? `当前 ${selected.currentPhase} / ${selected.totalPhases}`
      : "—";
  }

  if (phaseSelect) {
    phaseSelect.replaceChildren();
    if (!selected) {
      phaseSelect.append(new Option("—", "1"));
      phaseSelect.disabled = true;
    } else {
      phaseSelect.disabled = settings.targetMode !== "specific";
      for (let phase = 1; phase <= selected.totalPhases; phase += 1) {
        phaseSelect.append(new Option(`阶段 ${phase}`, String(phase)));
      }
      phaseSelect.value = String(
        Math.min(selected.totalPhases, Math.max(1, settings.targetPhase)),
      );
    }
  }

  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-mode]",
  )) {
    const active = button.dataset.mode === settings.targetMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }

  const hasUsablePhase =
    !settings.phaseEnabled || (sceneReady && automations.length > 0);
  const canTrigger =
    role === "GM" &&
    sceneReady &&
    backgroundReady &&
    hasUsablePhase &&
    Date.now() >= busyUntil;
  if (trigger) {
    trigger.disabled = !canTrigger;
    trigger.title = !sceneReady
      ? "请先打开一个场景"
      : !backgroundReady
        ? "正在连接扩展后台"
        : settings.phaseEnabled && automations.length === 0
          ? "请先配置 Phases Automated，或关闭阶段联动"
          : "";
  }
  if (preview) {
    preview.disabled = !sceneReady || Date.now() < busyUntil;
  }
}

function syncAll(): void {
  syncValues();
  syncPhaseUI();
}

function buildGmView(): void {
  app.innerHTML = `
    <section class="hero">
      <div class="hero__top">
        <span class="eyebrow"><span class="eyebrow__spark">✦</span> OBR TRANSITION</span>
        <span class="role-badge" id="roleBadge">GM</span>
      </div>
      <h1>符卡展开</h1>
      <p class="hero__sub">全桌白闪 · 音效同步 · 阶段转场</p>
    </section>

    <main class="content">
      <section class="panel">
        <div class="panel__head">
          <h2>转场</h2>
          <output id="durationValue" class="value">1.4s</output>
        </div>

        <label class="field">
          <span class="field__label">
            <span>白闪时长</span>
            <span class="hint">0.6 – 8.0 秒</span>
          </span>
          <input id="duration" type="range" min="600" max="8000" step="100" />
        </label>

        <label class="field">
          <span class="field__label">
            <span>音效音量</span>
            <output id="volumeValue" class="value value--small">80%</output>
          </span>
          <input id="volume" type="range" min="0" max="100" step="1" />
        </label>

        <div class="sound-row">
          <label class="check">
            <input id="soundEnabled" type="checkbox" />
            <span class="check__box" aria-hidden="true"></span>
            <span>播放音效</span>
          </label>
          <button id="testSound" class="mini-btn" type="button">试听音效</button>
        </div>
      </section>

      <section class="panel">
        <div class="panel__head">
          <h2>Phases Automated</h2>
          <label class="switch" title="是否在转场期间切换阶段">
            <input id="phaseEnabled" type="checkbox" />
            <span class="switch__track" aria-hidden="true"></span>
          </label>
        </div>

        <div id="phaseState" class="phase-state">
          <span class="phase-state__dot" aria-hidden="true"></span>
          <span id="phaseStateText">正在检测阶段存档…</span>
          <button id="refreshPhases" class="link-btn" type="button">刷新</button>
        </div>

        <fieldset id="phaseFields" class="phase-fields">
          <label class="field">
            <span class="field__label">
              <span>阶段组</span>
              <span id="phaseSummary" class="hint">—</span>
            </span>
            <select id="automationSelect"></select>
          </label>

          <div class="segmented" role="group" aria-label="目标阶段">
            <button data-mode="next" type="button">下一阶段</button>
            <button data-mode="specific" type="button">指定阶段</button>
          </div>

          <label id="specificWrap" class="field">
            <span class="field__label"><span>目标阶段</span></span>
            <select id="targetPhase"></select>
          </label>

          <p class="note">
            <span class="note__icon">✦</span>
            只更新当前阶段并套用已存快照；不会写入、覆盖或删除任何阶段存档。切换在白屏最亮时执行。
          </p>
        </fieldset>

        <div id="phaseEmpty" class="empty" hidden>
          未检测到阶段存档。请先安装并配置 Phases Automated，或关闭上方的阶段联动。
        </div>
      </section>
    </main>

    <footer class="footer">
      <button id="trigger" class="primary" type="button">
        <span class="primary__spark" aria-hidden="true">✦</span>
        播放白闪转场
      </button>
      <button id="preview" class="ghost" type="button">仅预览本机</button>
      <div id="feedback" class="feedback" role="status"></div>
      <p class="footnote">所有玩家都会看到白闪；音效由各客户端同步播放。</p>
    </footer>
  `;

  bindGmControls();
}

function buildPlayerView(): void {
  app.innerHTML = `
    <section class="hero">
      <div class="hero__top">
        <span class="eyebrow"><span class="eyebrow__spark">✦</span> OBR TRANSITION</span>
        <span class="role-badge role-badge--player">PLAYER</span>
      </div>
      <h1>符卡展开</h1>
      <p class="hero__sub">全桌白闪 · 音效同步 · 阶段转场</p>
    </section>
    <main class="content">
      <section class="panel player-panel">
        <div class="player-panel__mark" aria-hidden="true">✦</div>
        <h2>由 GM 触发</h2>
        <p class="player-panel__copy">
          当 GM 播放符卡展开时，本机将全屏白闪，并在白屏期间同步播放音效。
        </p>
        <p class="note">
          <span class="note__icon">✦</span>
          如果听不到声音，请先在 Owlbear 页面点击一次，再让 GM 重试。
        </p>
        <button id="testSound" class="ghost" type="button">试听音效</button>
        <div id="feedback" class="feedback" role="status"></div>
      </section>
    </main>
    <footer class="footer">
      <p class="footnote">你无需操作。保持 Owlbear 标签页在前台即可。</p>
    </footer>
  `;

  byId<HTMLButtonElement>("testSound")?.addEventListener("click", testSound);
}

function bindGmControls(): void {
  byId<HTMLInputElement>("duration")?.addEventListener("input", (event) => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    setSettings({ durationMs: value });
    syncValues();
  });

  byId<HTMLInputElement>("volume")?.addEventListener("input", (event) => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    setSettings({ volume: value / 100 });
    syncValues();
  });

  byId<HTMLInputElement>("soundEnabled")?.addEventListener("change", (event) => {
    setSettings({
      soundEnabled: (event.currentTarget as HTMLInputElement).checked,
    });
  });

  byId<HTMLInputElement>("phaseEnabled")?.addEventListener("change", (event) => {
    setSettings({
      phaseEnabled: (event.currentTarget as HTMLInputElement).checked,
    });
    syncPhaseUI();
  });

  byId<HTMLSelectElement>("automationSelect")?.addEventListener("change", (event) => {
    setSettings({
      automationId: (event.currentTarget as HTMLSelectElement).value,
    });
    syncPhaseUI();
  });

  byId<HTMLSelectElement>("targetPhase")?.addEventListener("change", (event) => {
    setSettings({
      targetPhase: Number((event.currentTarget as HTMLSelectElement).value),
    });
    syncPhaseUI();
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-mode]",
  )) {
    button.addEventListener("click", () => {
      const mode = button.dataset.mode === "specific" ? "specific" : "next";
      setSettings({ targetMode: mode });
      syncPhaseUI();
    });
  }

  byId<HTMLButtonElement>("refreshPhases")?.addEventListener("click", () => {
    void refreshScene();
  });

  byId<HTMLButtonElement>("testSound")?.addEventListener("click", testSound);
  byId<HTMLButtonElement>("trigger")?.addEventListener("click", () => {
    sendCommand("trigger");
  });
  byId<HTMLButtonElement>("preview")?.addEventListener("click", () => {
    sendCommand("preview");
  });
}

function testSound(): void {
  const audio = new Audio(SFX_PATH);
  audio.volume = settings.volume;
  audio.play().catch((error: unknown) => {
    console.warn("[whiteflash] test sound failed", error);
    showFeedback("浏览器阻止了音效，请先点击 Owlbear 页面再试。", "warn");
  });
}

function buildConfig(): TriggerConfig {
  const selected = currentAutomation();
  const phase: PhaseRequest | null =
    settings.phaseEnabled && selected
      ? {
          automationId: selected.id,
          mode: settings.targetMode,
          phase: Math.min(
            selected.totalPhases,
            Math.max(1, settings.targetPhase),
          ),
        }
      : null;

  return {
    sessionId: newSessionId(),
    durationMs: settings.durationMs,
    volume: settings.volume,
    soundEnabled: settings.soundEnabled,
    switchPercent: settings.switchPercent,
    phase,
  };
}

function sendCommand(type: "trigger" | "preview"): void {
  if (!sceneReady) {
    showFeedback("请先打开一个场景。", "warn");
    return;
  }
  if (!bus || !backgroundReady) {
    showFeedback("扩展后台尚未连接，请关闭面板后重试。", "error");
    return;
  }
  if (settings.phaseEnabled && automations.length === 0) {
    showFeedback("未检测到 Phases Automated 阶段；请先配置或关闭联动。", "warn");
    return;
  }
  if (settings.phaseEnabled && !currentAutomation()) {
    showFeedback("请选择一个有效的阶段组。", "warn");
    return;
  }

  const config = buildConfig();
  const command: BusCommand = { type, config };
  bus.postMessage(command);

  busyUntil = Date.now() + Math.min(settings.durationMs + 700, 3500);
  syncPhaseUI();
  window.setTimeout(syncPhaseUI, Math.min(settings.durationMs + 750, 3550));

  showFeedback(
    type === "trigger"
      ? "已向全桌广播白闪转场。"
      : "正在本机预览白闪转场。",
    "ok",
  );
}

async function refreshScene(): Promise<void> {
  if (role !== "GM") return;
  try {
    sceneReady = await OBR.scene.isReady();
    automations = sceneReady ? readAutomations(await OBR.scene.getMetadata()) : [];
  } catch (error) {
    console.warn("[whiteflash] could not read scene", error);
    sceneReady = false;
    automations = [];
  }
  syncPhaseUI();
}

function setupBus(): void {
  if (busSetup) return;
  busSetup = true;
  if (typeof BroadcastChannel === "undefined") {
    showFeedback("当前浏览器不支持 BroadcastChannel，无法连接后台。", "error");
    return;
  }
  bus = new BroadcastChannel(BUS_CHANNEL);
  bus.addEventListener("message", (event: MessageEvent) => {
    if (
      typeof event.data === "object" &&
      event.data !== null &&
      (event.data as { type?: string }).type === "pong"
    ) {
      backgroundReady = true;
      if (pingTimer !== undefined) window.clearTimeout(pingTimer);
      syncPhaseUI();
    }
  });

  let attempts = 0;
  const ping = () => {
    if (backgroundReady || attempts >= 20) {
      if (!backgroundReady && role === "GM") {
        showFeedback("扩展后台连接较慢；如按钮不可用，请重新打开本面板。", "warn");
      }
      return;
    }
    attempts += 1;
    bus?.postMessage({ type: "ping" });
    pingTimer = window.setTimeout(ping, 450);
  };
  ping();

  window.addEventListener("pagehide", () => {
    if (pingTimer !== undefined) window.clearTimeout(pingTimer);
    bus?.close();
    bus = null;
  });
}

function subscribeScene(): void {
  if (sceneSubscribed) return;
  sceneSubscribed = true;

  OBR.scene.onMetadataChange((metadata) => {
    automations = readAutomations(metadata);
    if (role === "GM") syncPhaseUI();
  });

  OBR.scene.onReadyChange((ready) => {
    sceneReady = ready;
    if (ready) void refreshScene();
    else {
      automations = [];
      syncPhaseUI();
    }
  });
}

async function init(): Promise<void> {
  app.innerHTML = `
    <div class="loading">
      <div class="loading__spark">✦</div>
      <div>正在连接 Owlbear…</div>
    </div>
  `;

  try {
    role = await OBR.player.getRole();
  } catch {
    role = "PLAYER";
  }

  OBR.player.onChange((player) => {
    if (player.role !== role) {
      role = player.role;
      if (role === "GM") {
        buildGmView();
        setupBus();
        subscribeScene();
        void refreshScene();
      } else {
        buildPlayerView();
      }
    }
  });

  if (role === "GM") {
    buildGmView();
    setupBus();
    subscribeScene();
    syncAll();
    await refreshScene();
  } else {
    buildPlayerView();
  }
}

function start(): void {
  if (starting) return;
  starting = true;
  void init();
}

if (OBR.isReady) start();
else OBR.onReady(start);
