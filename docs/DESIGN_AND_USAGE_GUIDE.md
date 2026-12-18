# FDE Release Hub — 核心设计思路与使用展示指南

> 对应《FDE X 研发测试题》交付要求第 3 项：说明项目的核心设计思路，并展示项目的使用与验收方式。
> - **线上实机演示**：[https://fde.agonionce.beer](https://fde.agonionce.beer)
> - **GitHub 源码仓库**：[https://github.com/Agonionce/fde-release-hub](https://github.com/Agonionce/fde-release-hub)

![FDE Release Hub 多业务工作台实拍（明亮模式）](./assets/workspace-kanban.png)
![FDE Release Hub 多业务工作台实拍（暗夜模式）](./assets/workspace-kanban-dark.png)

---

## 一、 问题本质与核心设计目标

在真实的软件研发协作中，**底层代码活动（分支、Commit、MR/PR、CI 流水线、Tag、Release 分支）** 与 **上层项目管理视角（需求进度、发版范围、线上生效状态）** 往往存在断层。项目经理最关心的三个高频问题是：

1. **需求状态追踪**：一个需求现在处于什么状态？（`开发中` / `测试中` / `待合入` / `已合入` / `已发布`）
2. **需求发布溯源**：一个需求是在哪个版本发布的？
3. **版本交付清单**：一个版本发布了哪些需求？

**FDE Release Hub** 的核心设计哲学是 **“配置化接入、Git 事件自动驱动、跨仓最短板防漏发、异常回滚闭环可溯源”**：
- **默认多业务隔离与 30 秒接入**：原生采用多业务空间（`Business`）架构，每个业务可绑定 `1..N` 个代码仓库（`Repository`），各仓库可独立选择 **主干发布（Trunk-Based）** 或 **分支发布（Branch Release）** 预设模板。
- **零手工维护进度**：开发者只需按团队既有习惯在分支名、MR 标题或 Commit Message 中带上需求编号（如 `PAY-101`、`GRW-203`），平台通过消费 Git Webhook 事件即可自动推进需求状态、归属发布版本并推送飞书交互卡片。
- **进阶工程闭环**：完整建模了 **跨仓库“木桶最短板”状态聚合**、**分支发布 `main → develop` 反合防污染**、**线上版本紧急回滚（Rollback）** 与 **Hotfix 补丁修复重发**。

---

## 二、 系统架构与面向对象抽象设计

系统采用 **Contract-First 全栈 TypeScript Monorepo** 架构，使用零外部依赖的本地 **SQLite（`@libsql/client` + `Drizzle ORM`）** 实现关系型持久化与串行事务隔离，保证任何评审环境均可一条命令启动。

```mermaid
flowchart TB
  subgraph External["外部研发与协同平台（抽象边界）"]
    GL["GitLab / GitHub Raw Webhooks"]
    SIM["内置交互式 Webhook 模拟器 & 剧本引擎"]
    FS["飞书群机器人 / 其他 IM 渠道"]
  end

  subgraph Server["后端领域引擎 (@fde/server · Fastify 5 + Drizzle + SQLite)"]
    direction TB
    ADP["IGitWebhookAdapter 适配层\nNormalizedWebhookAdapter | GitLabWebhookAdapter"]
    ENG["Webhook 领域事件编排器 (ingest & Changes 事务单元)"]
    STR["IReleaseWorkflowStrategy 发布策略引擎\nTrunkBasedReleaseStrategy | BranchReleaseStrategy"]
    AGG["跨仓状态机 & 木桶最短板聚合器 (@fde/shared)"]
    IMS["IIMNotificationSender 消息发送抽象接口\nFeishuAuditDryRunSender (构造飞书卡片并落库审计)"]
    DB[("SQLite 关系数据库\n(支持 file: 持久化与 :memory: 测试隔离)")]
  end

  subgraph Web["前端项目管理工作台 (@fde/web · React 19 + Vite + Tailwind)"]
    KB["5 阶段需求看板 / 高密度表格\n(含多仓最短板刻度条 & 需求溯源抽屉)"]
    RC["版本发布中心 & Release Notes\n(含一键紧急版本回滚)"]
    SB["模拟沙盒 & 飞书卡片实时预览台\n(支持单步剧本 / 自定义载荷 / 一键重置)"]
    OB["30 秒新业务快捷接入向导"]
  end

  GL --> ADP
  SIM --> ADP
  ADP --> ENG
  ENG --> STR
  ENG --> AGG
  ENG --> DB
  ENG --> IMS
  IMS -. "抽象接口边界 (Dry-Run 审计可观测)" .-> FS
  Web <-->|"REST API (@fde/shared Zod 强类型契约)"| Server
```

### 三大核心抽象接口（呼应题目第 1、2 项要求）

| 抽象接口 / 模块 | 代码位置 | 设计意图与落地实现 |
| :--- | :--- | :--- |
| **`IGitWebhookAdapter`** | 契约：`packages/shared/src/webhooks.ts`<br>实现：`apps/server/src/adapters/git.ts` | **隔离不同 Git 托管平台的 Webhook 载荷差异**。定义了 7 种标准化领域事件（`branch.created`、`commit.pushed`、`mr.opened`、`mr.updated`、`mr.merged`、`tag.pushed`、`release.published`）。内置 `NormalizedWebhookAdapter`（标准抽象事件）与 `GitLabWebhookAdapter`（完整解析真实 GitLab `push`、`tag_push`、`merge_request`、`pipeline` 原始 JSON，包括 `0000` 删除引用过滤与稀疏字段更新）。扩展 GitHub 只需新增一个 `GitHubWebhookAdapter` 类。 |
| **`IIMNotificationSender`** | 契约：`packages/shared/src/im.ts`<br>实现：`apps/server/src/adapters/feishu.ts` | **抽象外部 IM 消息推送能力**（题目允许只定义接口不连外部公网）。默认注入 `FeishuAuditDryRunSender`：不发起外部公网请求，但严格按业务订阅开关构造真实的 **飞书交互卡片（`FeishuInteractiveCard`，含红/绿/蓝/紫/橙状态色头、Markdown 正文与结构化字段）** 并持久化至 `im_notifications` 表，让前端工作台能以飞书群聊卡片气泡的形式实时展示每一条通知。 |
| **`IReleaseWorkflowStrategy`** | 实现：`apps/server/src/strategies/workflows.ts` | **策略模式解耦不同业务/仓库的分支与发版规范**。`TrunkBasedReleaseStrategy` 封装主干合入与 `build-YYMMDD.N` Tag 校验；`BranchReleaseStrategy` 封装 `develop` 集成、`release/x.x.x` 切出、`main` 稳定合入以及 `main → develop` 反合识别。 |

---

## 三、 核心领域建模与状态机推演

### 1. 多业务、多仓库实体关系模型

在现代前后端分离与微服务团队中，**“1 个业务包含多个仓库、1 个需求跨越前后端多个 MR”** 是常态。平台在数据层原生采用 `1:N` 建模（当某需求只涉及 1 个仓库时自然退化为单仓体验，零额外操作负担）：

```mermaid
erDiagram
  BUSINESS ||--o{ REPOSITORY : "绑定 1..N 个仓库"
  BUSINESS ||--o{ REQUIREMENT : "管理业务需求 (如 PAY-101)"
  REQUIREMENT ||--o{ REQUIREMENT_REPO_TRACK : "每个涉及仓库一条研发轨迹"
  REPOSITORY ||--o{ REQUIREMENT_REPO_TRACK : "承载仓库维度状态"
  REQUIREMENT_REPO_TRACK }o--o{ BRANCH : "关联开发/修复分支"
  REQUIREMENT_REPO_TRACK }o--o{ MERGE_REQUEST : "关联 1..N 个 MR"
  REPOSITORY ||--o{ RELEASE : "产出版本 (Tag / Release / Hotfix)"
  RELEASE ||--o{ RELEASE_TRACK : "版本交付清单 (Release Notes)"
  REQUIREMENT_REPO_TRACK ||--o{ RELEASE_TRACK : "当前生效 & 历史回滚版本溯源"
```

### 2. 单仓库轨迹的 5 阶段标准状态机

平台严格保留题目定义的 **5 个标准状态词**，将底层 Git 分支、MR 评审/CI 状态与发版信号精确映射如下：

| 阶段序号 | 标准状态枚举 | 中文展示 | 精确 Git 触发条件 |
| :---: | :--- | :--- | :--- |
| **1** | `DEVELOPING` | **开发中** | ① 需求新建并勾选预期仓库；或 ② 匹配需求单号（如 `feat/PAY-101-*`）的分支创建 / Commit 推送；或 ③ MR 处于 `Draft` 草稿、CI `FAILED`、`CHANGES_REQUESTED`、或已关闭未合入。 |
| **2** | `TESTING` | **测试中** | 向集成主干 / 发布分支发起正式 MR（`isDraft = false`），正在执行 CI 流水线（`PENDING` / `RUNNING`）或带有 `testing` 标签等待测试验收。 |
| **3** | `PENDING_MERGE` | **待合入** | 开放状态的 MR 同时满足 **CI 检查通过（`SUCCESS`）** 且 **代码评审已批准（`APPROVED` 或 `approved`/`ready-to-merge` 标签）**。 |
| **4** | `MERGED` | **已合入** | 该需求在当前仓库下所有关联开放 MR 均已合入目标分支（`main` / `develop` / `release/*`），等待正式发版；**或已发布版本发生紧急回滚后退回待重发状态**。 |
| **5** | `RELEASED` | **已发布** | 已合入的轨迹随正式版本（主干规范 Tag、`release/x.x.x` 发布/合入 `main`、或 `hotfix/*` 补丁发布）上线生效，记录 `publishedVersion`。 |

> **同仓多 MR 聚合**：若同一需求在同一仓库先后提了 2 个 MR（如主功能 MR 已合入，又补提了一个修 Bug 的开放 MR），该仓轨迹会自动取未完成 MR 的状态，避免提前显示“已合入”。

### 3. 跨仓库「木桶最短板」状态聚合算法（Shortest-Plank Rollup）

当一个需求（例如 `PAY-102：微信分账部分退款`）同时涉及后端 `pay-api` 与前端 `pay-web` 时：
- **痛点**：如果后端先合入代码甚至先发了版，单仓模型会错误地将需求标为“已合入/已发布”，导致项目经理误判或前端漏发。
- **解法（`aggregateRequirementStatus`）**：
  $$\text{Status}(\text{Requirement}) = \min_{t \in \text{Tracks}} \text{Rank}(t.\text{status})$$
  例如 `pay-api` 为 `已合入 (Rank 4)`、`pay-web` 为 `测试中 (Rank 2)`，需求总状态严格约束为 **`测试中`**，并在卡片上通过可视化的 **最短板刻度条（Plank Gauge）** 直接标出 `0/2 仓已发布 · 最短板 pay-web`。只有 `2/2` 仓库全部发布后，需求总状态才跃迁为 **`已发布`**。

### 4. 双发布模式版本归属与「反合防污染」设计

#### 模式 A：主干发布（`TRUNK_BASED`）
- 开发者从 `main` 切分支开发，MR 合入 `main` 后轨迹进入 `已合入`（`publishedReleaseId = null`）。
- 当 `main` 上推送符合仓库正则规范（默认 `^build-\d{6}\.\d+$`，如 `build-261217.1`）的 `tag.pushed` 事件时，自动创建 `TRUNK_TAG` 类型版本，并将当前主干上所有 `已合入` 待发需求自动归属到该版本、批量流转为 **`已发布`**。

#### 模式 B：分支发布（`BRANCH_RELEASE`）与反合识别
1. **切出 `release/x.x.x` 快照锁定**：当从 `develop` 切出 `release/1.2.0` 时，自动生成 `IN_PROGRESS` 状态的版本候选，并将切出时刻 `develop` 上所有待发的 `已合入` 需求快照锁定为 `candidateVersion = 1.2.0`（此后新合入 `develop` 的需求不会混入 `1.2.0`；但直接向 `release/1.2.0` 合入的发版前修复 MR 会自动追加进 `1.2.0`）。
2. **正式发布与合入 `main`**：支持通过 `release.published`、`v1.2.0` Tag 或 `release/1.2.0 → main` 合入事件完成版本正式发布，关联需求全部流转为 **`已发布`**，并自动标记仓库 `needsBackMerge = true`（提醒团队将稳定分支变更反合回 `develop`）。
3. **反合（Back-Merge）防污染**：当 `main → develop`（或 `release/1.2.0 → develop`）发起/合入反合 MR 时，即使 MR 标题或历史 Commit 中带有 `PAY-101`、`PAY-102` 等单号，`isBackMergeMR` 也会将其精准识别为**系统同步反合**——自动消除仓库的 `待反合` 警告、标记版本 `backMergedToTrunk = true` 并发送飞书反合完成通知，**绝不篡改或降级已发布需求的状态**。

### 5. 进阶建模：线上版本回滚（Rollback）与 Hotfix 修复闭环

为什么我们没有生造第 6 个叫“已回滚”的主状态，而是通过 **`已合入 (MERGED) + rollbackInfo 告警标记`** 来建模回滚？
- **工程事实一致**：线上服务从 `v1.1.0` 紧急回滚到上一版本时，需求代码本身依然合入在 Git 分支上（并未丢失代码），只是生产环境暂时撤销了该版本的部署，等待修复后随新版本重新发布。
- **状态机严谨闭环**：
  1. **触发回滚（`POST /api/releases/:id/rollback`）**：版本 `v1.1.0` 标记为 `ROLLED_BACK`（保留历史交付记录不丢失审计轨迹）；该版本关联的仓库轨迹从 `已发布` 自动降级回 **`已合入`** 并挂载 `rollbackInfo`（`回滚待重发`）；通过木桶算法，跨仓需求 `PAY-101` 的整体状态同步降级为 `已合入`、亮起红色告警徽标，并立即向飞书群推送**红色回滚告警卡片**。
  2. **Hotfix 紧急修复重发**：开发者从 `main` 切出 `hotfix/1.1.1-PAY-101` 合入 `main` 并发布 `v1.1.1`（`HOTFIX` 类型）。系统精准隔离 `develop` 上的未发需求，仅将本次 Hotfix 修复关联需求及 `main` 上待恢复的回滚轨迹重新推进至 **`已发布 (@ v1.1.1)`**，自动清除回滚告警，并在分支发布模式下点亮 **`待反合至 develop`** 提醒！

---

## 四、 项目启动与使用展示方式

### 1. 环境要求与一键启动

- 环境：`Node.js >= 20`（已在 `Node v24.14.1` 完整验证）、`pnpm`

```bash
# 1. 安装工作区依赖
pnpm install

# 2. （可选）手动初始化/重置演示数据库（服务首次启动时也会自动迁移并写入演示种子数据）
pnpm db:seed

# 3. 一键并行启动后端 Fastify API (:3001) 与前端 Vite 工作台 (:5173)
pnpm dev
```

浏览器打开 **http://localhost:5173** 即可进入工作台（左下角绿灯显示 `已连接后端 /api`）。

---

### 2. 三大核心问题直观查阅路径

打开工作台后，默认预置了两条采用不同发布模式的业务线：**`支付核心交易线 (PAY)`**（分支发布 + 前后端双仓）与 **`增长活动引擎 (GRW)`**（主干发布 + 单仓）。

1. **查看“一个需求现在处于什么状态”**：
   - 在左侧选择 **「需求」**，默认展示 **5 列状态看板**（支持右上角一键切换为 **高密度表格视图**，并支持按状态、仓库、关键词及 `仅回滚告警` 过滤）。
   - 观察 **`PAY-102`（测试中）**：可直观看到跨仓木桶最短板刻度条——`pay-api` 已合入，但 `pay-web` 仍在测试中，因此整体严格停留在 `测试中`。
2. **查看“一个需求是在哪个版本发布的”**：
   - 在看板直接查看卡片底部的绿色版本胶囊（如 `PAY-101` 展示 `pay-api@v1.1.0` 与 `pay-web@v1.1.0`）。
   - 点击任意需求卡片打开右侧 **「需求详情溯源抽屉」**：可查看每个关联仓库的分支、MR（含 CI 与 Review 状态）、**当前线上生效版本 + 历史曾发布（含已回滚）版本记录**，以及完整的 Git 事件流转时间轴。
3. **查看“一个版本发布了哪些需求”**：
   - 在左侧导航点击 **「版本发布」**：按时间线查看各仓库的所有版本（清晰区分 `主干 Tag`、`Release 分支`、`Hotfix` 类型，以及 `合并至 main` / `已反合 develop` 状态）。
   - 点击任意版本卡片打开 **「版本详情与 Release Notes 抽屉」**：即可查看该版本交付的完整需求清单、关联 MR 以及一键 **「紧急版本回滚」** 入口。

---

### 3. 三套内置交互剧本一键验收（无需配置外部 GitLab）

点击右上角 **「模拟器」**（可边看看板边同屏抽屉演示）或左侧导航 **「模拟沙盒」**，平台内置了 3 套端到端验收剧本：

- **剧本 1：主干发布全流程（`增长活动引擎 GRW`）**
  - 依次点击「执行下一步」（或一键「自动播放」）：直观观察 `GRW-203` 从切出 `feat/GRW-203-poster-qrcode` 分支（`开发中`）→ 提 MR 进入 CI（`测试中`）→ CI 通过且评审批准（`待合入`）→ 合入 `main`（`已合入`）→ 推送 `build-261217.1` Tag 后连同主干待发的 `GRW-202` 一起跃迁为 **`已发布`**，同时右侧实时弹出飞书群通知卡片。
- **剧本 2：跨双仓木桶聚合 + 分支发布 + 反合防污染（`支付核心交易线 PAY`）**
  - 完整演示 `PAY-102` 前端过测合入 → 后端先行发布 `v1.2.0` 时木桶效应阻止需求提前变绿（显示 `1/2 仓已发布`）→ 前端完成 `v1.2.0` 发布后整体跃迁为 `已发布` → 最后执行 `main → develop` 反合 MR 验证已发布需求绝不被回退污染。
- **剧本 3：进阶闭环 —— 线上版本紧急回滚 + Hotfix 修复重发（`支付核心交易线 PAY`）**
  - 第 1 步触发 `pay-api v1.1.0` 紧急回滚，观察 `PAY-101` 自动降级回 `已合入`、亮起红色 `回滚待重发` 告警并收到红色飞书告警卡片；第 2~3 步从 `main` 切出 `hotfix/1.1.1-PAY-101` 合入并发布 `v1.1.1`，观察 `PAY-101` 自动恢复为 `已发布` 并触发 `待反合至 develop` 提醒。

> 演示过程中随时可点击沙盒右上角 **「重置演示环境」**（双击确认），1 秒恢复干净的初始种子数据反复体验。此外，沙盒中的 **「自定义 Webhook 发送器」** 还支持直接构造标准事件或发送 **原生 GitLab Webhook JSON**（`POST /api/webhooks/gitlab/:repoId`）验证多平台适配能力。

---

### 4. 新业务 30 秒极速接入演示

点击左侧边栏 **「+ 新建业务快捷接入」**：
1. 输入业务标识（如 `AI`，自动作为需求单号匹配前缀 `AI-101`）与业务名称（如 `智能客服引擎`）；
2. 选择默认工作流预设（**主干发布** 或 **分支发布**，自动预填分支与 Tag 正则规范），并在同屏一次性添加 `1..N` 个代码仓库；
3. 配置飞书通知群名称与订阅事件开关，点击提交即可完成新业务开箱接入。

---

## 五、 自动化测试与质量保障

全仓内置 **76 项自动化单元与集成测试**（覆盖共享状态机原语、内存 SQLite 并发事务隔离、主干发布、分支发布与反合防污染、跨仓木桶聚合、回滚与 Hotfix 恢复、GitLab 原始 Webhook 解析、新业务接入校验、明亮/暗夜/跟随系统三态主题切换以及前端关键交互视图）：

```bash
# 全仓 TypeScript 严格类型检查
pnpm typecheck

# 运行前后端全部 76 项自动化测试
pnpm test

# 构建前端生产产物（React.lazy + manualChunks 按需拆包，主入口仅 ~141 KB）
pnpm build
```
