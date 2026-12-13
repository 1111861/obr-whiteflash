# 白闪转场 · 符卡展开

一款给 **Owlbear Rodeo（枭熊）** 使用的自定义扩展。

GM 点击一次，全桌所有玩家同时看到**全屏白闪转场**并听到「符卡展开」音效；转场在白屏最亮时切换 **Phases Automated** 的阶段，然后淡出，露出新的阶段状态。转场时长、音量和目标阶段都可以在面板里调整。

> 设计目标：只读取并套用已有的阶段快照，**不写入、不覆盖、不删除任何阶段存档**。

---

## 功能

- **全桌同步白闪**：通过 Owlbear broadcast 广播，每个玩家本地打开全屏遮罩，不依赖地图上的 token。
- **同步音效**：内置 `spellcard-unfold.wav`（即你提供的「符卡展开.wav」），随转场自动播放。
- **时长可调**：0.6–8.0 秒，淡入 / 保持 / 淡出自动分配。
- **音量可调**：0–100%，可单独关闭音效。
- **Phases Automated 联动**：
  - 选择任意阶段组；
  - 「下一阶段」或「指定阶段」；
  - 在白屏最亮时切换，玩家不会看到旧阶段被替换的瞬间。
- **阶段存档保护**：
  - 只改阶段组里的实时 `currentPhase` 字段；
  - 只把 token 上已经存在的 `phaseN` 快照复制到 token 状态；
  - 不调用 Phases Automated 的 `changePhase` / `setPhaseData`，不创建新阶段快照；
  - 遇到已知的空图像快照边界情况会直接取消，而不是冒险写入。
- **仅本机预览**：GM 可以先预览白闪和音效，不会广播、不切阶段。
- **玩家视图**：玩家打开面板只会看到说明和「试听音效」，无法触发全桌转场。

---

## 安装

### 方式 A：本地开发 / 立即试用

要求 Node.js 20.19+（或 22.12+）。

```bash
cd owlbear-whiteflash
npm install
npm run dev
```

然后在 Owlbear Rodeo 的 [Profile](https://owlbear.app/profile) 里点击 **Add Extension**，填入：

```text
http://localhost:5173/manifest.json
```

创建房间时勾选这个扩展即可。

> 本地开发时 Owlbear 页面和 `npm run dev` 必须在同一台机器上。修改代码后 Vite 会热更新；如果扩展清单或入口页改动，刷新 Owlbear 页面。

### 方式 B：部署到静态站点

```bash
npm install
npm run build
```

把 `dist/` 整个目录上传到任意 **HTTPS** 静态托管（Cloudflare Pages、Netlify、Vercel、Render、GitHub Pages 等）。

然后在 Owlbear Profile 里填：

```text
https://你的域名/manifest.json
```

部署时请确保站点根路径就是 `dist` 的内容（不要多套一层目录），因为清单和资源使用根路径 `/`。

### 方式 C：直接使用打包好的 `dist`

仓库里的 `dist/` 已经是构建产物，可以直接上传到你自己的 HTTPS 静态站点，然后安装其中的 `manifest.json`。不需要在本地运行 Node。

如果想先在本地验证 `dist`，可以：

```bash
npm install
npm run preview -- --host 127.0.0.1 --port 4173
```

然后在 Owlbear Profile 中安装：

```text
http://localhost:4173/manifest.json
```

---

## 使用

1. 房间中先安装并启用 **Phases Automated**，至少创建一个阶段组，并把 token 加入该阶段组。
2. GM 打开 **白闪转场** 面板。
3. 设置：
   - **白闪时长**：默认 1.4 秒；
   - **音效音量**：默认 80%；
   - **阶段组**：选择要切换的 Phases Automated 阶段组；
   - **下一阶段 / 指定阶段**：选择目标阶段。
4. 点击 **播放白闪转场**。
5. 所有玩家本地会：
   - 全屏白屏淡入；
   - 在白屏最亮时，GM 客户端切换阶段并套用快照；
   - 白屏淡出，显示新阶段；
   - 同时播放符卡展开音效。

### 仅预览本机

点击 **仅预览本机**，只会在 GM 自己的屏幕上播放白闪和音效，不会广播，也不会改变阶段。适合先确认时长和音量。

### 关闭阶段联动

把 **Phases Automated** 右侧的开关关掉，就只做白闪 + 音效，不碰任何阶段数据。此时即使没有安装 Phases Automated 也可以正常使用。

---

## Phases Automated 联动原理

> 适配版本：Phases Automated **1.3.2**（数据格式 `com.phases-automated/*`）。

Phases Automated 把数据分成两类：

| 数据 | 存储位置 | 我们的处理 |
| --- | --- | --- |
| 阶段组定义 + 当前阶段 | 场景 metadata：`com.phases-automated/automations` | 只把选中阶段组的 `currentPhase` 改成目标值；其余字段原样写回 |
| 每个 token 的阶段快照 | token metadata：`com.phases-automated/phase1`、`phase2`… | **只读**；把目标阶段快照复制到 token 的显示状态，不写回快照 |

具体流程：

1. 读取场景 metadata，找到阶段组；
2. 计算目标阶段；
3. 校验目标快照（包括空图像快照的风险检查）；
4. 更新阶段组的 `currentPhase`；
5. 等待 Phases Automated 感知新的当前阶段；
6. 用 `updateItems` 把目标阶段快照套用到该阶段组的 token；
7. 不调用 `setPhaseData`，所以不会初始化或覆盖 `phaseN` 存档。

### 关于「不修改原本的阶段存档」

本扩展不直接写入任何 `com.phases-automated/phaseN` 数据。阶段组的 `currentPhase` 是**实时运行状态**，不是阶段存档；它必须变化才能切换阶段。

一个客观限制：Phases Automated 自身会在检测到 token 状态变化时同步当前阶段的存档。如果在转场期间其他人同时在拖动 token，或者某个阶段快照本身不完整，Phases Automated 可能按它自己的逻辑写入数据。为了降低风险：

- 转场只改目标阶段组中 token 的显示状态，并尽量精确匹配快照；
- 如果目标阶段包含「图像快照为 null」的已知危险情况，直接取消切换；
- 建议不要在转场进行中同时手动编辑 token。

如果未来 Phases Automated 大版本修改了 metadata 格式，扩展会检测不到阶段组并自动回退为「仅白闪」，不会乱写数据。

---

## 音效说明

- 内置文件：`public/sfx/spellcard-unfold.wav`（由你提供的 `符卡展开.wav` 复制而来）。
- 通过 manifest 的 `autoplay` 权限，让扩展 iframe 自动播放。
- 浏览器仍可能因为自动播放策略阻止声音。遇到时：
  1. 先在 Owlbear 页面点击一次；
  2. 再让 GM 播放转场；
  3. 检查系统 / 标签页音量，以及面板里的音量是否被调到 0。
- 音效版权归原作者所有，请仅在你拥有使用权的场合使用。

---

## 常见问题

### 玩家看不到白闪

- 确认房间创建时勾选了本扩展，且所有玩家都加载了扩展；
- 让玩家刷新一次 Owlbear 页面；
- 玩家需要保持 Owlbear 标签页在前台，后台标签页的动画/音频会被浏览器节流。

### 没有声音

- 先点击一次 Owlbear 页面，再重试；
- 检查面板音量、系统音量、标签页是否静音；
- 浏览器可能会阻止自动播放，这是浏览器策略，不是阶段数据问题。

### 阶段没有切换

- 确认 Phases Automated 已安装，并且当前场景里有阶段组；
- 确认 token 已加入所选阶段组；
- 查看面板中阶段组的状态和当前阶段；
- 如果出现「阶段切换失败」提示，按提示检查阶段快照是否完整；
- 扩展不会在没有阶段组时偷偷只切一半，它会提示并保持安全。

### 面板按钮一直是灰的

- 顶部状态应显示「已连接」；
- 如果显示「等待场景」，先打开一个场景；
- 如果按钮提示「正在连接扩展后台」，关闭面板再打开，让弹窗和 background 重新握手。

---

## 目录结构

```text
owlbear-whiteflash/
├─ manifest.json             # Owlbear 扩展清单（项目根目录，源文件）
├─ public/
│  ├─ icon.svg
│  └─ sfx/spellcard-unfold.wav
├─ src/
│  ├─ background.ts          # 广播、打开全屏 modal、调度阶段切换
│  ├─ popover.ts             # GM 控制面板 / 玩家说明
│  ├─ overlay.ts             # 全屏白闪动画 + 音效
│  ├─ styles/popover.css
│  └─ lib/
│     ├─ constants.ts
│     ├─ types.ts
│     ├─ config.ts           # 广播数据校验
│     ├─ settings.ts         # GM 本地设置
│     ├─ timeline.ts         # 白闪时间轴
│     ├─ phaseSnapshot.ts    # 纯函数：读取/套用阶段快照
│     └─ phaseAutomation.ts  # 安全切换阶段（不写 phaseN）
├─ scripts/
│  └─ sync-manifest.mjs      # 构建/开发前把根目录清单复制到 public
├─ tests/                    # Vitest 单元测试 + mock OBR 集成测试
├─ index.html                # 控制面板入口
├─ background.html           # background 入口
├─ overlay.html              # 全屏白闪入口
└─ vite.config.ts
```

`manifest.json` 只保留在项目根目录。`npm run dev` / `npm run build` 会自动把它复制到 `public/manifest.json`，再由 Vite 输出到 `dist/manifest.json`，所以：

- **GitHub 仓库提交根目录的 `manifest.json`**；
- 不要提交自动生成的 `public/manifest.json`（已在 `.gitignore` 中忽略）；
- 实际安装时仍然使用部署后的 `dist/manifest.json`（或 dist 压缩包里的那一份）。

---

## 开发与验证

```bash
npm run dev      # 本地开发
npm run build    # 类型检查 + 生产构建
npm test         # 21 个单元 / mock 集成测试
```

测试覆盖：

- 时间轴分配、时长边界、切换时机夹取；
- 广播数据校验、恶意/异常输入；
- 设置持久化与范围修正；
- 阶段快照读取、目标阶段计算、套用快照但不改 metadata；
- mock Owlbear SDK 下的完整阶段切换：只改 `currentPhase`，token 快照保持原样。

---

## 兼容性

- Owlbear Rodeo 扩展 API：`manifest_version: 1`
- `@owlbear-rodeo/sdk` 3.x
- Phases Automated 1.3.x 的数据键（`com.phases-automated/automations`、`com.phases-automated/phaseN`）
- 需要支持 `BroadcastChannel`、`OBR.modal`、`OBR.broadcast` 的现代浏览器（Chrome / Edge / Firefox 近期版本）

如果 Phases Automated 更新后数据格式变化，扩展会安全降级为白闪 + 音效，不会修改阶段数据。
