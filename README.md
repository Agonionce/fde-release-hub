# FDE Release Hub — 多业务 Git 驱动研发与版本发布协同平台

面向多业务线、多代码仓库的研发项目与版本发布管理平台（参考 Linear / 飞书项目设计），通过消费抽象 Git Webhook 事件自动驱动需求状态流转、跨仓木桶状态聚合、版本归属溯源、Hotfix 与版本回滚闭环，并通过抽象 IM 接口推送飞书交互卡片通知。

## 快速启动

```bash
pnpm install
pnpm db:seed
pnpm dev
```

- **前端工作台**：http://localhost:5173
- **后端 API 服务**：http://localhost:3001/api/health

## 核心设计文档
- 架构与领域/接口契约规范：[docs/ARCHITECTURE_AND_CONTRACT.md](./docs/ARCHITECTURE_AND_CONTRACT.md)
- 多 Agent 协作工程规范：[AGENTS.md](./AGENTS.md)
