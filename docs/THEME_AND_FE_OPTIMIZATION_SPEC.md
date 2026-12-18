# FDE Release Hub — 三模式主题配色与前端优化设计规范

> **Mode B Frontend Architecture Spec** · Owner: Antigravity (Chief Architect) → Executor: Claude Code + Opus 5.5 (`fde-fe` / `apps/web/**`)

---

## 1. 功能目标

为工作台引入 **企业级三态主题系统（明亮 `light` / 暗夜 `dark` / 跟随系统 `system`）**，消除现有组件中硬编码的亮色值（如 `bg-white`、`bg-[#...]`），并同步完成首屏渲染性能、包体积拆包与高频交互体验优化。

---

## 2. 三态主题架构（Zero-FOUC & 实时系统联动）

1. **状态模型与持久化**：
   - `ThemePreference = 'light' | 'dark' | 'system'`（默认 `'system'`，持久化键：`localStorage['fde.theme']`）。
   - `ResolvedTheme = 'light' | 'dark'`：当 `preference === 'system'` 时，通过 `window.matchMedia('(prefers-color-scheme: dark)')` 实时解析，并监听 `change` 事件——系统外观切换时无需刷新页面即可毫秒级联动。
2. **防首屏白闪（Pre-Paint Script in `apps/web/index.html`）**：
   - 在 `<head>` 内注入轻量同步脚本：首帧绘制前读取 `fde.theme` 与 `matchMedia`，在 `document.documentElement` 上同步设置 `.dark` class、`data-theme="light|dark"` 以及 `style.colorScheme = 'light' | 'dark'`（确保原生滚动条、`<select>` 下拉菜单、输入框控件与系统暗色渲染一致）。
3. **主题切换器交互位置（双入口、零打扰）**：
   - **主入口（`PageHeader` 右上角工具栏）**：紧凑优雅的三段式图标胶囊或快捷切换控件（`Sun` 明亮 / `Moon` 暗夜 / `Monitor` 跟随系统，具备 `role="radiogroup"` 与 `aria-label="主题模式"`；选中 `跟随系统` 时 hover title 提示 `跟随系统（当前：明亮/暗夜）`）。
   - **侧边栏底部辅助入口（`Sidebar` 底部状态栏旁）**：在展开态与 60px 折叠态下均保持协调，方便任意页面随时切换。

---

## 3. 双色板语义 Token 设计（Daylight 明亮 vs Obsidian 暗夜）

> **设计原则（Linear / 飞书项目 Operate 模式）**：
> - 暗夜模式**严禁使用纯黑 `#000000`**，采用冷调黑曜石色阶，通过 **表面亮度递进（`rail < canvas < surface < elevated`）+ 1px 细腻描边** 表达层级，克制阴影。
> - 所有语义色改由 `index.css` 中的 RGB 通道 CSS 变量（如 `--c-surface: 255 255 255`）驱动，`tailwind.config.js` 使用 `rgb(var(--c-...) / <alpha-value>)`，确保透明度修饰符（如 `bg-rail/70`、`bg-brand/20`）在双模式下均完整生效。

### 3.1 基础表面、边框与文字层级

| 语义 Token | Tailwind 类名示例 | 明亮模式 (`Daylight`) | 暗夜模式 (`Obsidian`) | 用途说明 |
| :--- | :--- | :--- | :--- | :--- |
| `rail` | `bg-rail` | `#EEF1F5` (`238 241 245`) | `#0D1017` (`13 16 23`) | 最底层：左侧导航栏、看板列凹槽底色 |
| `rail-hover` | `hover:bg-rail-hover` | `#E4E8EE` (`228 232 238`) | `#1A202E` (`26 32 46`) | 侧栏与次级控件悬停态 |
| `rail-active` | `bg-rail-active` | `#DDE3EC` (`221 227 236`) | `#232B3D` (`35 43 61`) | 侧栏当前激活导航项 |
| `canvas` | `bg-canvas` | `#F7F8FA` (`247 248 250`) | `#11141C` (`17 20 28`) | 主工作区画布背景、弹窗底栏 |
| `surface` | `bg-surface` | `#FFFFFF` (`255 255 255`) | `#181C26` (`24 28 38`) | **核心卡片层**：需求卡、表格、筛选栏、输入框（替换原 `bg-white`） |
| `elevated` | `bg-elevated` | `#FFFFFF` (`255 255 255`) | `#1F2533` (`31 37 51`) | **浮层表面**：详情抽屉、模态框、Toast、Segmented 激活滑块、飞书卡片底色 |
| `code` | `bg-code` | `#F8F9FB` (`248 249 251`) | `#131720` (`19 23 32`) | 代码块、Webhook JSON 预览区背景 |
| `line` | `border-line` | `#E4E7EC` (`228 231 236`) | `#252C3B` (`37 44 59`) | 常规分割线、卡片外框 |
| `line-strong` | `border-line-strong` | `#D0D5DD` (`208 213 221`) | `#343E52` (`52 62 82`) | 输入框边框、虚线占位框 |
| `ink` | `text-ink` | `#1F2329` (`31 35 41`) | `#F0F3F8` (`240 243 248`) | 一级主标题与核心正文（对比度 > 13:1） |
| `ink-2` | `text-ink-2` | `#4B5361` (`75 83 97`) | `#B8C1CF` (`184 193 207`) | 二级正文、仓库名、表头 |
| `ink-3` | `text-ink-3` | `#646B77` (`100 107 119`) | `#8A95A7` (`138 149 167`) | 三级辅助说明、时间戳（暗色对比度 ≥ 4.8:1） |
| `ink-4` | `text-ink-4` | `#9AA1AC` (`154 161 172`) | `#5E687A` (`94 104 122`) | 占位符、装饰性弱图标 |

### 3.2 品牌色、5 阶段生命周期状态色与告警色（暗夜防刺眼调校）

暗夜模式下，所有 `*-soft` 胶囊底色转为**低明度宝石暗底**，`*-ink` 转为**高明度柔光色**，使 `STATUS_TONE`、`RELEASE_STATUS_META`、`CI_META` 等无需修改类名即可在暗夜下获得 ≥ 4.6:1 的清晰可读性：

| 状态域 | Token 组 (`DEFAULT` / `soft` / `ink`) | 明亮模式 (`Daylight`) | 暗夜模式 (`Obsidian`) |
| :--- | :--- | :--- | :--- |
| **Brand (主色)** | `brand` / `brand-hover` / `brand-soft` / `brand-ink` | `#3370FF` / `#245BDB` / `#EBF1FF` / `#1D4FD7` | `#4C8DFF` / `#699FFF` / `#182747` / `#96BEFF` |
| **开发中 (`dev`)** | `st-dev` / `st-dev-soft` / `st-dev-ink` | `#8A93A3` / `#EEF0F3` / `#4B5361` | `#8E98A8` / `#232836` / `#C5CDD9` |
| **测试中 (`test`)** | `st-test` / `st-test-soft` / `st-test-ink` | `#F2A50C` / `#FFF5DE` / `#8A5600` | `#F5B027` / `#332610` / `#FCD36D` |
| **待合入 (`pend`)** | `st-pend` / `st-pend-soft` / `st-pend-ink` | `#8B5CF6` / `#F2ECFF` / `#6234D4` | `#A37CFA` / `#281F45` / `#D0B9FF` |
| **已合入 (`merged`)** | `st-merged` / `st-merged-soft` / `st-merged-ink` | `#1B9AD6` / `#E3F4FC` / `#0A6596` | `#33B1EB` / `#132C3F` / `#82D5FA` |
| **已发布 (`rel`)** | `st-rel` / `st-rel-soft` / `st-rel-ink` | `#2EA44F` / `#E6F6EA` / `#17743A` | `#3FB950` / `#142F20` / `#82E88B` |
| **回滚告警 (`alert`)** | `alert` / `alert-soft` / `alert-ink` / `alert-line` | `#E0245E` / `#FDECF1` / `#B4153F` / `#F6C1D0` | `#F24976` / `#391725` / `#FF9AB3` / `#6E243D` |
| **待反合 (`debt`)** | `debt` / `debt-soft` / `debt-ink` / `debt-line` | `#F07B1D` / `#FFF2E5` / `#A84B00` / `#FBD3AE` | `#F48C36` / `#362213` / `#FDBA74` / `#6B3C18` |

---

## 4. 必须清理的硬编码陷阱点清单

1. **全量排查 `bg-white` 与硬编码十六进制色值**：
   - 将卡片、筛选条、表格、输入框中的 `bg-white` 统一替换为 `bg-surface`；将模态框、抽屉、Toast、Segmented 激活滑块替换为 `bg-elevated`（注意保留主按钮 `bg-brand text-white`、告警红徽标 `bg-alert text-white` 等实心彩色底上的合理白色文字）。
2. **`PRIORITY_META` 对比度反转修复（`presentation.ts`）**：
   - `P0` 当前为 `border-ink bg-ink text-white` —— 在暗夜模式下 `ink` 为浅白 `#F0F3F8`，配 `text-white` 会导致白底白字不可见！须改为 `border-ink bg-ink text-surface`；`P1`/`P2` 中的 `bg-white` 同步改为 `bg-surface`。
3. **飞书交互卡片暗夜适配（`feishu-card.tsx` & `presentation.ts`）**：
   - 移除 `feishu-card.tsx` 中的 `#DEE0E3`、`#FFFFFF`、`#1F2329`、`#646A73`、`#F2F3F5`、`#EFF0F1` 硬编码，改用语义类 `bg-elevated`、`border-line`、`text-ink`、`text-ink-3`、`bg-rail`。
   - 为 `FEISHU_TEMPLATE` 提供明亮/暗夜双套卡片头配色（或基于 `resolvedTheme` 返回对应的深色系色头，如暗夜下 `green` 头使用 `header: '#153020', title: '#85EA8E'`，`red` 头使用 `header: '#391725', title: '#FF9AB3'`，`blue` 头使用 `header: '#182747', title: '#96BEFF'`），还原真实飞书桌面端暗夜卡片视觉。
4. **动画与骨架屏暗夜适配（`tailwind.config.js` & `index.css`）**：
   - `flash-ring` 动画终点不要硬编码 `backgroundColor: '#FFFFFF'`（暗夜下会闪白块），改为使用 `rgb(var(--c-surface))` 或仅做品牌色光环过渡。
   - `.skeleton` 闪烁渐变与全局滚动条颜色改由 CSS 变量驱动，在暗夜下呈现柔和深灰微光。
   - 模态遮罩层统一调整为 `bg-black/45 dark:bg-black/65 backdrop-blur-[1px]`，增强暗夜浮层分离度。

---

## 5. 前端性能与交互体验同步优化清单

1. **打包体积拆包优化（Code-Splitting）**：
   - 使用 `React.lazy` + `Suspense` 按需加载非首屏重型模块（如 `SandboxView`、`OnboardingDialog`、`RollbackDialog`），并在 `vite.config.ts` 配置合理的 `manualChunks`（分离 `react`、`lucide-react`、`zod`），显著降低首屏主包体积。
2. **高频刷新数据体验优化**：
   - 检查 `WorkspaceProvider` 的业务列表请求逻辑，在剧本连续步进触发 `refresh()` 时保持已有 DOM 稳定刷新（Stale-While-Revalidate 体验），无闪烁跳动。
3. **PM 键盘效率与无障碍增强**：
   - 在需求页支持按 `/` 键快速聚焦搜索框（焦点不在输入框时），完善主题切换器的键盘左右方向键 / Tab 可访问性。
   - 同步更新 `apps/web/DESIGN.md` 记录暗夜色板规范，并在 `apps/web/tests/theme.test.tsx` 新增三态主题切换、`localStorage` 持久化与 `matchMedia` 跟随系统实时联动单元测试。
