# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** 研发 PM / 发布经理 / Tech Lead。白天在办公室桌面大屏上长时间打开工作台，日常盯盘多业务线的需求进度与版本发布，同时在飞书群里接收发版与回滚通知。
- **Secondary:** 评审与新成员，通过内置的 Git Webhook 模拟器与剧本（Playbook）理解平台如何由 Git 事件驱动状态流转。

## Product Purpose

FDE Release Hub 是一个由 Git 事件驱动的多业务研发需求与版本发布管理平台，直接回答三个问题：

1. 一个需求现在处于什么状态（开发中 / 测试中 / 待合入 / 已合入 / 已发布）？
2. 一个需求是在哪个版本发布的（按仓库归因，含被回滚的历史版本）？
3. 一个版本发布了哪些需求（Release Notes 需求清单）？

成功标准：PM 不需要问研发，就能从工作台得到以上答案；发生版本回滚时，受影响需求被立刻、显眼地标出。

## Positioning

需求状态不是人工拖拽卡片，而是由分支、MR、Tag、Release 等 Git 事件自动推导；跨多仓库的需求按「木桶最短板」聚合（整体状态 = 各仓轨迹中最低的状态），并原生支持主干发布、分支发布（含反合）、Hotfix 与一键版本回滚。

## Operating Context

- 业务（Business）以大写 key 标识（如 `PAY`、`GRW`），每个业务绑定 1..N 个仓库，每个仓库独立选择工作流：主干发布（`TRUNK_BASED`，main + `build-YYMMDD.N` Tag）或分支发布（`BRANCH_RELEASE`，develop → release/x.y.z → main + 反合 develop）。
- 需求 key 形如 `PAY-101`，从分支名 / MR 标题 / 提交信息中自动提取。
- IM 通知以飞书互动卡片（Interactive Card）形式投递到业务配置的群，当前为 Dry-Run 审计记录。
- 前后端通过 `@fde/shared` 的 Zod 契约协作；前端仅通过 `apiClient` 访问后端。

## Capabilities and Constraints

- 五个规范状态不可增删：`DEVELOPING` 开发中、`TESTING` 测试中、`PENDING_MERGE` 待合入、`MERGED` 已合入、`RELEASED` 已发布。
- 版本回滚：被回滚仓轨迹从 `RELEASED` 回到 `MERGED` 并带 `rollbackInfo`，父需求 `hasRollbackAlert: true`（UI 显示「回滚待重发」）。
- 分支发布仓库可能处于 `needsBackMerge`（待反合至 develop）状态，需要醒目提醒。
- 后端未就绪时，`VITE_API_MOCK=true` 启用前端内存状态机，按契约完整运转。
- 前端只拥有 `apps/web/**`。

## Evidence on Hand

- 演示种子数据：`packages/shared/src/fixtures.ts`（`DEMO_*`：PAY 支付核心交易线双仓分支发布、GRW 增长活动引擎单仓主干发布、三个演示剧本）。这些数据是演示用合成数据。
- 无真实客户、指标或截图；不得杜撰。

## Product Principles

1. 状态即事实：每个状态都能追溯到具体 Git 事件，界面展示证据（分支、MR、CI、Review、Tag）。
2. 最短板优先：跨仓需求永远先展示限制它的那个仓库。
3. 风险前置：回滚告警与待反合提醒在任何视图都不被埋没。
4. 高密度但可扫读：面向每天使用的专业用户，信息密度优先于引导与装饰。
