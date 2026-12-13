import{c as e,d as t,l as n,n as r,r as i}from"./constants-BN2fFjjl.js";import{a,o}from"./phaseSnapshot-DqTGq8oV.js";var s={durationMs:1400,volume:.8,soundEnabled:!0,switchPercent:30,phaseEnabled:!0,automationId:``,targetMode:`next`,targetPhase:1};function c(e,t,n){return Math.min(n,Math.max(t,e))}function l(e){return typeof e==`object`&&!!e}function u(e){if(!l(e))return{...s};let t=Number(e.durationMs),n=Number(e.volume),r=Number(e.switchPercent),a=Number(e.targetPhase);return{durationMs:Number.isFinite(t)?c(Math.round(t),600,i):s.durationMs,volume:Number.isFinite(n)?c(n,0,1):s.volume,soundEnabled:typeof e.soundEnabled==`boolean`?e.soundEnabled:s.soundEnabled,switchPercent:Number.isFinite(r)?c(Math.round(r),0,100):s.switchPercent,phaseEnabled:typeof e.phaseEnabled==`boolean`?e.phaseEnabled:s.phaseEnabled,automationId:typeof e.automationId==`string`?e.automationId:``,targetMode:e.targetMode===`specific`?`specific`:`next`,targetPhase:Number.isFinite(a)?Math.max(1,Math.round(a)):s.targetPhase}}function d(t){let n=t;if(!n)try{n=globalThis.localStorage}catch{return{...s}}try{let t=n?.getItem(e);return t?u(JSON.parse(t)):{...s}}catch{return{...s}}}function f(t,n){let r=n;if(!r)try{r=globalThis.localStorage}catch{return}try{r?.setItem(e,JSON.stringify(t))}catch{}}var p=document.getElementById(`app`);if(!p)throw Error(`Missing #app`);var m=p,h=null,g=d(),_=[],v=!1,y=null,b=!1,x,S,C=0,w=!1,T=!1,E=!1;function D(e){return document.getElementById(e)}function O(e){return`${(e/1e3).toFixed(1).replace(/\.0$/,``)}s`}function k(e){g=u({...g,...e}),f(g)}function A(e,t=`ok`){let n=D(`feedback`);n&&(n.textContent=e,n.className=`feedback is-${t}`,S!==void 0&&window.clearTimeout(S),S=window.setTimeout(()=>{n.textContent=``,n.className=`feedback`},4200))}function j(){return _.find(e=>e.id===g.automationId)}function M(){if(_.length===0){g.automationId&&(g.automationId=``,f(g));return}j()||(g.automationId=_[0].id,f(g));let e=j();e&&g.targetPhase>e.totalPhases&&(g.targetPhase=e.totalPhases,f(g))}function N(){let e=D(`duration`),t=D(`durationValue`),n=D(`volume`),r=D(`volumeValue`),i=D(`soundEnabled`),a=D(`phaseEnabled`);e&&(e.value=String(g.durationMs)),t&&(t.value=O(g.durationMs)),n&&(n.value=String(Math.round(g.volume*100))),r&&(r.value=`${Math.round(g.volume*100)}%`),i&&(i.checked=g.soundEnabled),a&&(a.checked=g.phaseEnabled)}function P(){M();let e=D(`phaseState`),t=D(`phaseStateText`),n=D(`phaseFields`),r=D(`phaseEmpty`),i=D(`automationSelect`),a=D(`phaseSummary`),o=D(`targetPhase`),s=D(`specificWrap`),c=D(`trigger`),l=D(`preview`),u=j();if(e&&(e.classList.toggle(`is-ok`,v&&_.length>0),e.classList.toggle(`is-warn`,v&&_.length===0)),t&&(t.textContent=v?_.length?`已连接 · ${_.length} 个阶段组`:`未检测到阶段组`:`等待场景…`),n&&(n.disabled=!v||!g.phaseEnabled||_.length===0),r&&(r.hidden=!v||_.length>0),s&&(s.hidden=g.targetMode!==`specific`),i){if(i.replaceChildren(),_.length===0)i.append(new Option(`未检测到阶段组`,``));else{for(let e of _)i.append(new Option(`${e.name} · ${e.currentPhase}/${e.totalPhases}`,e.id));i.value=g.automationId}}if(a&&(a.textContent=u?`当前 ${u.currentPhase} / ${u.totalPhases}`:`—`),o){if(o.replaceChildren(),!u)o.append(new Option(`—`,`1`)),o.disabled=!0;else{o.disabled=g.targetMode!==`specific`;for(let e=1;e<=u.totalPhases;e+=1)o.append(new Option(`阶段 ${e}`,String(e)));o.value=String(Math.min(u.totalPhases,Math.max(1,g.targetPhase)))}}for(let e of document.querySelectorAll(`[data-mode]`)){let t=e.dataset.mode===g.targetMode;e.classList.toggle(`is-active`,t),e.setAttribute(`aria-pressed`,String(t))}let d=!g.phaseEnabled||v&&_.length>0;c&&(c.disabled=!(h===`GM`&&v&&b&&d&&Date.now()>=C),c.title=v?b?g.phaseEnabled&&_.length===0?`请先配置 Phases Automated，或关闭阶段联动`:``:`正在连接扩展后台`:`请先打开一个场景`),l&&(l.disabled=!v||Date.now()<C)}function F(){N(),P()}function I(){m.innerHTML=`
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
  `,R()}function L(){m.innerHTML=`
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
  `,D(`testSound`)?.addEventListener(`click`,z)}function R(){D(`duration`)?.addEventListener(`input`,e=>{k({durationMs:Number(e.currentTarget.value)}),N()}),D(`volume`)?.addEventListener(`input`,e=>{k({volume:Number(e.currentTarget.value)/100}),N()}),D(`soundEnabled`)?.addEventListener(`change`,e=>{k({soundEnabled:e.currentTarget.checked})}),D(`phaseEnabled`)?.addEventListener(`change`,e=>{k({phaseEnabled:e.currentTarget.checked}),P()}),D(`automationSelect`)?.addEventListener(`change`,e=>{k({automationId:e.currentTarget.value}),P()}),D(`targetPhase`)?.addEventListener(`change`,e=>{k({targetPhase:Number(e.currentTarget.value)}),P()});for(let e of document.querySelectorAll(`[data-mode]`))e.addEventListener(`click`,()=>{k({targetMode:e.dataset.mode===`specific`?`specific`:`next`}),P()});D(`refreshPhases`)?.addEventListener(`click`,()=>{H()}),D(`testSound`)?.addEventListener(`click`,z),D(`trigger`)?.addEventListener(`click`,()=>{V(`trigger`)}),D(`preview`)?.addEventListener(`click`,()=>{V(`preview`)})}function z(){let e=new Audio(n);e.volume=g.volume,e.play().catch(e=>{console.warn(`[whiteflash] test sound failed`,e),A(`浏览器阻止了音效，请先点击 Owlbear 页面再试。`,`warn`)})}function B(){let e=j(),t=g.phaseEnabled&&e?{automationId:e.id,mode:g.targetMode,phase:Math.min(e.totalPhases,Math.max(1,g.targetPhase))}:null;return{sessionId:o(),durationMs:g.durationMs,volume:g.volume,soundEnabled:g.soundEnabled,switchPercent:g.switchPercent,phase:t}}function V(e){if(!v){A(`请先打开一个场景。`,`warn`);return}if(!y||!b){A(`扩展后台尚未连接，请关闭面板后重试。`,`error`);return}if(g.phaseEnabled&&_.length===0){A(`未检测到 Phases Automated 阶段；请先配置或关闭联动。`,`warn`);return}if(g.phaseEnabled&&!j()){A(`请选择一个有效的阶段组。`,`warn`);return}let t={type:e,config:B()};y.postMessage(t),C=Date.now()+Math.min(g.durationMs+700,3500),P(),window.setTimeout(P,Math.min(g.durationMs+750,3550)),A(e===`trigger`?`已向全桌广播白闪转场。`:`正在本机预览白闪转场。`,`ok`)}async function H(){if(h===`GM`){try{v=await t.scene.isReady(),_=v?a(await t.scene.getMetadata()):[]}catch(e){console.warn(`[whiteflash] could not read scene`,e),v=!1,_=[]}P()}}function U(){if(w)return;if(w=!0,typeof BroadcastChannel>`u`){A(`当前浏览器不支持 BroadcastChannel，无法连接后台。`,`error`);return}y=new BroadcastChannel(r),y.addEventListener(`message`,e=>{typeof e.data==`object`&&e.data!==null&&e.data.type===`pong`&&(b=!0,x!==void 0&&window.clearTimeout(x),P())});let e=0,t=()=>{b||e>=20?!b&&h===`GM`&&A(`扩展后台连接较慢；如按钮不可用，请重新打开本面板。`,`warn`):(e+=1,y?.postMessage({type:`ping`}),x=window.setTimeout(t,450))};t(),window.addEventListener(`pagehide`,()=>{x!==void 0&&window.clearTimeout(x),y?.close(),y=null})}function W(){T||(T=!0,t.scene.onMetadataChange(e=>{_=a(e),h===`GM`&&P()}),t.scene.onReadyChange(e=>{v=e,e?H():(_=[],P())}))}async function G(){m.innerHTML=`
    <div class="loading">
      <div class="loading__spark">✦</div>
      <div>正在连接 Owlbear…</div>
    </div>
  `;try{h=await t.player.getRole()}catch{h=`PLAYER`}t.player.onChange(e=>{e.role!==h&&(h=e.role,h===`GM`?(I(),U(),W(),H()):L())}),h===`GM`?(I(),U(),W(),F(),await H()):L()}function K(){E||(E=!0,G())}t.isReady?K():t.onReady(K);