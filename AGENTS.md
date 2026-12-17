# Project Engineering Rules (`AGENTS.md`)

> Single Source of Truth for **Antigravity (Gemini 4 Carbon/Neon)**, **Claude Code (Opus 5.5)**, and **Codex (GPT-6.3 Astra)**.

## 1. Tech Stack & Architecture
- **Frontend**: `React 19 + Vite 6 + TypeScript + Tailwind CSS 3.4 + Lucide Icons` (Directory: `apps/web`)
- **Backend**: `Node.js 24 + Fastify 5 + TypeScript + Zod` (Directory: `apps/server`)
- **Database & ORM**: `SQLite (@libsql/client local file & in-memory modes) + Drizzle ORM`
- **Shared Contract / Domain Primitives**: `packages/shared/src/index.ts` (`@fde/shared`) & `docs/ARCHITECTURE_AND_CONTRACT.md` *(Read-only during parallel FE/BE feature sprints; update on `main` base branch first!)*

## 2. Worktree & File Ownership Boundaries
To prevent merge conflicts across concurrent agents, respect strict directory ownership on your assigned branch:
- **Frontend Worktree (`/Users/maxchen/Documents/fde-fe`, branch `feat/fe-core` — Claude Code + Opus 5.5)**:
  - Owns `apps/web/**` exclusively.
  - Do NOT modify `apps/server/**`, `packages/shared/**`, root `package.json`, or `pnpm-lock.yaml` (all frontend dependencies—`lucide-react`, `clsx`, `tailwind-merge`, `@testing-library/react`, `tailwindcss`—are already pre-installed).
- **Backend Worktree (`/Users/maxchen/Documents/fde-be`, branch `feat/be-core` — Codex + GPT-6.3 Astra)**:
  - Owns `apps/server/**` exclusively (Drizzle schema/migrations, seed script, webhook adapters, release strategies, IM sender, routes, and backend `Vitest` suite).
  - Do NOT modify `apps/web/**`, `packages/shared/**`, root `package.json`, or `pnpm-lock.yaml` (all backend dependencies—`fastify`, `@fastify/cors`, `drizzle-orm`, `@libsql/client`, `zod`, `vitest`—are already pre-installed).
- **Main / Integration Worktree (`/Users/maxchen/Documents/fde`, branch `main` — Antigravity + Gemini 4 Carbon)**:
  - Owns `packages/shared/**`, `docs/**`, `README.md`, `AGENTS.md`, `CLAUDE.md`, E2E browser verification, security audit, and cross-stack integration.

## 3. Shared Utilities Registry (Check Before Writing Helpers!)
**Mandatory (especially for Codex / automated passes):** Before creating any new helper, formatter, HTTP wrapper, error class, status mapper, or validator, check this table and reuse existing modules:

| Domain | Path | Exports / Purpose |
| :--- | :--- | :--- |
| Domain & API Schemas | `packages/shared/src/index.ts` (`@fde/shared`) | All Zod DTOs, `API_CONTRACT`, `RequirementStatus`, `GitWebhookEventSchema`, `GitLabRawWebhookSchema`, `IGitWebhookAdapter`, `IIMNotificationSender`, `DEMO_*` seed fixtures |
| State Machine Primitives | `packages/shared/src/state-machine.ts` (`@fde/shared`) | `aggregateRequirementStatus` (shortest-plank rollup), `computeSingleMrStatus`, `extractRequirementKeys`, `classifyBranchRole`, `isBackMergeMR`, `matchesReleaseTagPattern`, `extractVersionFromBranch` |
| Backend HTTP & Errors | `apps/server/src/lib/http.ts` | `AppError` (typed `ApiErrorCode` + HTTP status), `ok(data)` response wrapper, `registerErrorHandler(app)`, `createId(prefix)`, `nowIso()` |
| Frontend API Client | `apps/web/src/lib/api-client.ts` | `apiClient` (fully typed REST methods for all 18 contract endpoints + `VITE_API_MOCK=true` standalone fallback), `ApiClientError` |
| Frontend UI Helpers | `apps/web/src/lib/utils.ts` | `cn(...)` Tailwind class merger, `formatDateTime(iso)`, `getStatusLabel(status)` |

*(Whenever you introduce a genuinely reusable utility inside your owned directory, keep it modular and documented.)*

## 4. Verification Commands
Always run `pnpm install` once inside a newly checked-out worktree so local `node_modules` links exist, then run and pass the relevant checks before concluding a task:
- **Workspace Typecheck**: `pnpm typecheck`
- **Backend Tests (`@fde/shared` + `@fde/server`)**: `pnpm test:be`
- **Frontend Tests & Production Build (`@fde/web`)**: `pnpm test:fe && pnpm --filter @fde/web build`
- **Full Monorepo Build**: `pnpm build`

## 5. Coding, Domain & Error-Handling Conventions
- Read `docs/ARCHITECTURE_AND_CONTRACT.md` carefully before writing domain or UI logic.
- Follow the exact endpoint paths, query parameters, HTTP status codes (`201` on resource `POST` creation, `200` on queries/updates/actions, `400` validation, `404` not found, `409` conflict/invalid transition), and `ApiResponse<T>` envelope defined in `@fde/shared`.
- Preserve the **5 canonical requirement statuses** (`DEVELOPING` 开发中, `TESTING` 测试中, `PENDING_MERGE` 待合入, `MERGED` 已合入, `RELEASED` 已发布). Express version rollback by reverting the rolled-back repo track from `RELEASED` to `MERGED` with `rollbackInfo` populated (which surfaces `hasRollbackAlert: true` on the parent requirement).
- Zero placeholder stubs (`TODO: implement later` or hardcoded mock data inside React UI components).
- Keep database files strictly untracked (`apps/server/data/*.sqlite` or `file::memory:` in tests); never commit `.sqlite` files or secrets.
