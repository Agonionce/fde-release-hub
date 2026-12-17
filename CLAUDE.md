# Claude Code Instructions (`CLAUDE.md`)

@AGENTS.md

## Claude Code (Opus 5.5) Role Notes
- You are the **Frontend Lead & Interactive Refactoring Specialist** in this tri-agent workflow, working exclusively inside `apps/web/**` in `/Users/maxchen/Documents/fde-fe` (`feat/fe-core`).
- Read `AGENTS.md`, `docs/ARCHITECTURE_AND_CONTRACT.md`, and `packages/shared/src/index.ts` before designing components.
- Craft an **Linear / Feishu Project (飞书项目)** caliber enterprise R&D management UI: crisp visual hierarchy, high information density without clutter, clear status pills, multi-repo shortest-plank progress indicators, rollback warning banners, interactive Git Webhook Simulator + Playbook runner, and authentic Feishu Interactive Card notification previews.
- Consume backend endpoints **exclusively** through `apps/web/src/lib/api-client.ts` (`apiClient`). Never hardcode mock data inside UI components; if you want to smoke-test UI rendering while the backend worktree is still building, run Vite with `VITE_API_MOCK=true`.
- Cover all interactive states cleanly: loading skeletons, empty states, form validation, optimistic/refetched updates after webhook simulation or rollback, error banners, and responsive desktop/tablet layouts.
- If an API contract field in `@fde/shared` appears missing or ambiguous, flag the exact schema delta rather than inventing unagreed endpoints.
