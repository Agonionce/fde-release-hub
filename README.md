# FDE Release Hub — 多业务 Git 驱动研发与版本发布协同平台

> 《FDE X 研发测试题》完整全栈工程实现：通过消费抽象 Git Webhook 事件自动驱动多业务、多仓库需求生命周期流转（`开发中 → 测试中 → 待合入 → 已合入 → 已发布`）、版本发布归属溯源、Hotfix 与线上版本回滚闭环，并通过抽象 IM 接口推送飞书交互卡片通知。

- 🌐 **线上体验地址（HTTPS）**：[https://fde.agonionce.beer](https://fde.agonionce.beer)
- 📦 **GitHub 代码仓库**：[https://github.com/Agonionce/fde-release-hub](https://github.com/Agonionce/fde-release-hub)

![FDE Release Hub 工作台预览（明亮模式）](./docs/assets/workspace-kanban.png)
![FDE Release Hub 工作台预览（暗夜模式）](./docs/assets/workspace-kanban-dark.png)

---

## 核心特性一览

- **直答项目管理三大核心问题**：
  1. **需求状态追踪**：5 列状态看板 + 高密度表格双视图，内置**跨仓库「木桶最短板」状态聚合刻度条**（防止前后端多仓场景下单端先发版造成虚假“已发布”）。
  2. **需求版本溯源**：精确追踪每个关联仓库的当前生效版本与历史回滚版本记录，附带完整 Git 事件审计时间轴。
  3. **版本交付清单（Release Notes）**：自动归集主干 Tag、Release 分支或 Hotfix 版本包含的所有需求与关联 MR。
- **双主流研发发布策略 + 进阶异常闭环**：
  - **主干发布（`TRUNK_BASED`）**：`main` 合入 + `build-YYMMDD.N` 规范 Tag 自动打包归属。
  - **分支发布（`BRANCH_RELEASE`）**：`develop` 集成 → `release/x.x.x` 切出快照 → 发布合入 `main` → **`main → develop` 反合（Back-Merge）智能识别防状态污染**。
  - **版本回滚 & Hotfix 重发（Bonus）**：一键触发已发布版本回滚，自动将关联需求降级为 `已合入（回滚待重发告警）` 并推送红色飞书告警卡片；支持从 `main` 切出 `hotfix/*` 修复发版恢复上线并自动提醒反合 `develop`。
- **清晰的外部集成面向对象抽象**：
  - **Git Webhook 抽象层（`IGitWebhookAdapter`）**：同时提供标准抽象事件适配器（`NormalizedWebhookAdapter`）与原生 GitLab Webhook 载荷适配器（`GitLabWebhookAdapter`，支持 `push` / `tag_push` / `merge_request` / `pipeline`）。
  - **IM 消息发送抽象层（`IIMNotificationSender`）**：默认注入 `FeishuAuditDryRunSender`，无需外部公网配置即可生成标准飞书交互卡片并在前端实时预览。
- **多业务默认隔离 & 30 秒极速接入 + 内置交互模拟沙盒 + 三态主题体验**：
  - 向导式一键新建业务线、选择主干/分支工作流模板、批量绑定仓库与飞书通知规则；内置 **3 套一键演示剧本 + 自定义 Webhook 调试台 + 环境一键重置**。
  - 支持 **明亮（Daylight）/ 暗夜（Obsidian）/ 跟随系统** 三种主题模式无缝切换（首屏零白闪、多标签页与系统外观实时联动、飞书卡片双色板适配），支持 `/` 快捷键聚焦搜索与按需懒加载拆包（首屏入口仅 ~141 KB）。

---

## 30 秒快速启动

**前置环境**：`Node.js >= 20`（推荐 `v22` / `v24`）、`pnpm`

```bash
# 1. 安装依赖
pnpm install

# 2. 启动后端 API 服务 (http://localhost:3001) 与前端工作台 (http://localhost:5173)
#    （首次启动会自动执行 SQLite 表结构迁移并写入双业务线演示数据）
pnpm dev
```

打开浏览器访问：**http://localhost:5173**

---

## 文档导航

- 📘 **[核心设计思路与使用展示指南（必读交付文档）](./docs/DESIGN_AND_USAGE_GUIDE.md)** — 完整架构图、ER 模型、5 阶段状态机与跨仓木桶算法、主干/分支/反合/回滚/Hotfix 推演及分步演示路径。
- 📐 **[领域与 REST API 契约规范](./docs/ARCHITECTURE_AND_CONTRACT.md)** — 前后端共享契约与 18 个 REST 接口定义。
- 🤝 **[工程规范与共享工具注册表](./AGENTS.md)** — 目录边界、工具复用表与校验命令。

---

## 仓库目录结构

```text
fde/
├── packages/
│   └── shared/                 # @fde/shared: 前后端共享 Zod 契约、5 阶段状态机与木桶聚合纯函数、抽象接口、演示种子与剧本
├── apps/
│   ├── server/                 # @fde/server: Fastify 5 + Drizzle ORM + LibSQL(SQLite) 后端领域引擎
│   │   ├── src/adapters/       # IGitWebhookAdapter (Normalized + GitLab) & IIMNotificationSender (Feishu Dry-Run)
│   │   ├── src/strategies/     # IReleaseWorkflowStrategy (TrunkBasedReleaseStrategy & BranchReleaseStrategy)
│   │   ├── src/services/       # 需求/仓库接入、Webhook 编排、版本切出/发布/反合/回滚核心服务
│   │   ├── src/db/             # Drizzle SQLite 表结构、迁移文件与幂等 Seed
│   │   └── tests/              # 后端 31 项单元与内存库全链路集成测试
│   └── web/                    # @fde/web: React 19 + Vite 6 + Tailwind CSS 多业务工作台与交互沙盒
│       ├── src/features/       # 需求看板/表格/抽屉、版本发布中心/回滚弹窗、模拟器剧本/飞书预览台、30s 业务接入向导
│       ├── src/components/     # 最短板刻度条 (PlankGauge)、飞书交互卡片渲染器、事件时间轴与基础 UI 原语
│       └── tests/              # 前端 30 项组件与工作流交互测试
└── docs/
    ├── DESIGN_AND_USAGE_GUIDE.md
    └── ARCHITECTURE_AND_CONTRACT.md
```

---

## 校验与测试命令

```bash
pnpm typecheck   # 全仓 TypeScript 严格类型检查 (@fde/shared + @fde/server + @fde/web)
pnpm test        # 运行全仓 76 项 Vitest 自动化测试（含状态机、内存库并发事务、三态主题与 UI 交互）
pnpm build       # 全仓类型校验 + 前端多 Chunk 按需拆包生产构建
pnpm db:seed     # 手动幂等初始化/重置本地 SQLite 演示数据库
```
