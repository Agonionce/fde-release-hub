# FDE Release Hub — Architecture & Shared Contract Specification

> Authoritative Contract for **Antigravity (Main/QA)**, **Codex (`fde-be` Backend)**, and **Claude Code (`fde-fe` Frontend)**.
> Programmatic TypeScript & Zod source of truth: [`packages/shared/src/index.ts`](../packages/shared/src/index.ts).

---

## 1. Core Problem Answers & Domain Model

The platform models `Business (1) -> (N) Repository` and `Requirement (1) -> (N) RequirementRepoTrack`, answering three core PM questions accurately across multiple businesses and repositories:

1. **Q1: 一个需求现在处于什么状态？**
   - Canonical 5 statuses (`RequirementStatus`):
     `DEVELOPING` (开发中, rank 1) → `TESTING` (测试中, rank 2) → `PENDING_MERGE` (待合入, rank 3) → `MERGED` (已合入, rank 4) → `RELEASED` (已发布, rank 5).
   - **Multi-Repo Shortest-Plank Rule (`aggregateRequirementStatus`)**:
     Each linked repository computes its own track status independently. The requirement's overall status equals the **minimum rank** across its repository tracks (`min(track.status)`). If `pay-api` is `RELEASED` (`v1.2.0`) while `pay-web` is `TESTING`, the requirement's overall status is `TESTING` (`1/2 仓已发布`).
2. **Q2: 一个需求是在哪个版本发布的？**
   - Tracked per repository via `RequirementRepoTrackSummary.publishedVersion` and aggregated in `RequirementSummary.publishedVersions` (plus `RequirementDetail.releaseHistory` preserving rolled-back historical releases).
3. **Q3: 一个版本发布了哪些需求？**
   - Tracked via `ReleaseSummary.requirements` (`ReleaseRequirementItem[]`), auto-aggregated when a release tag is pushed (`TRUNK_BASED`), a release branch is cut & published (`BRANCH_RELEASE`), or a hotfix is published (`HOTFIX`).

---

## 2. Git Event → State Machine & Release Strategy Rules

### 2.1 Single-Repo Track Lifecycle (`RequirementRepoTrack`)
- **Key Extraction**: Use `extractRequirementKeys([branchName, mrTitle, mrDescription, commitMessage], business.key)` from `@fde/shared` (case-insensitive match, normalized to uppercase e.g. `PAY-101`). If a valid key matching `<BUSINESS_KEY>-\d+` does not exist in DB yet, auto-create the requirement with status `DEVELOPING` so zero developer work goes untracked.
- **Branch / Commit Events (`branch.created`, `commit.pushed`)**:
  - For a `FEATURE` or `HOTFIX` branch referencing `PAY-101`: ensure a `(requirementId, repoId)` track exists. If track has no merged/released state (or new open work begins), set `activeBranch` and keep status `DEVELOPING` (do NOT downgrade an already `RELEASED` track unless a new open MR is explicitly created for it).
  - For a `RELEASE` branch (`branch.created` with `release/x.x.x` in `BRANCH_RELEASE` mode): create an `IN_PROGRESS` `Release` (`releaseType: 'RELEASE_BRANCH'`) and snapshot all currently `MERGED` (unreleased) tracks on that repo as candidate requirements (`candidateVersion = '1.2.0'`).
- **Merge Request Events (`mr.opened`, `mr.updated`, `mr.merged`)**:
  - **Back-Merge Anti-Pollution (`isBackMergeMR`)**: In `BRANCH_RELEASE` mode, if `targetBranch === trunkBranch` (`develop`) and `sourceBranch === stableBranch` (`main`) or `release/*`:
    - Mark MR `isBackMerge = true`.
    - When `mr.merged`: set `repository.needsBackMerge = false`, `repository.lastBackMergedAt = now`, mark relevant releases `backMergedToTrunk = true`, and emit `BACK_MERGE_COMPLETED` IM card.
    - **NEVER modify or downgrade requirement statuses** even if historical keys (`PAY-101`) appear in the back-merge title!
  - **Release-to-Stable MR (`release/x.x.x -> main`)**:
    - When `mr.merged`: if `Release(x.x.x)` exists (or create it if cut directly via MR), finalize `mergedToStable = true` and transition release to `PUBLISHED` (if not already `PUBLISHED`), transitioning all associated repo tracks to `RELEASED`!
  - **Feature / Bugfix / Hotfix MRs**:
    - Open MRs compute status via `computeSingleMrStatus` (`DEVELOPING` if draft / CI failed / changes requested; `TESTING` if open & CI running/pending; `PENDING_MERGE` if CI `SUCCESS` + Review `APPROVED`).
    - When `mr.merged` into `trunkBranch` (`main` or `develop`), `release/*`, or `stableBranch` (for `hotfix/*`):
      - If no other open MRs remain on this `(requirementId, repoId)` track, track status becomes `MERGED`.
      - If target is an `IN_PROGRESS` `release/x.x.x` branch, also attach the requirement to that `IN_PROGRESS` release (`candidateVersion`).
      - If source is `hotfix/*` merging into `stableBranch` in `BRANCH_RELEASE` mode, set `repository.needsBackMerge = true`.

### 2.2 Release Publication (`tag.pushed` & `release.published`)
- **`TRUNK_BASED` (`tag.pushed` or `release.published` on `trunkBranch`)**:
  - Validate tag against `matchesReleaseTagPattern(tagName, repo.workflowConfig)`.
  - Create `PUBLISHED` `Release` (`releaseType: 'TRUNK_TAG'`, `version: tagName`).
  - Attribute all repo tracks currently in `MERGED` status (`publishedReleaseId == null`) to this release → set `status = 'RELEASED'`, `publishedVersion = version`, `publishedReleaseId = release.id`, `rollbackInfo = null`.
- **`BRANCH_RELEASE` (`release.published` or `tag.pushed` for `release/x.x.x`)**:
  - Create or finalize `Release` (`releaseType: 'RELEASE_BRANCH'`, `status: 'PUBLISHED'`).
  - Attribute candidate tracks (or all `MERGED` unreleased tracks on that repo if `release/*` was published directly without prior `branch.created` event) → transition tracks to `RELEASED`, clear `candidateVersion` & `rollbackInfo`.
- **`HOTFIX` (`release.published` or `tag.pushed` from `hotfix/*` or hotfix commits on `stableBranch`)**:
  - Create `PUBLISHED` `Release` (`releaseType: 'HOTFIX'`).
  - Attribute all `MERGED` tracks from `hotfix/*` MRs **PLUS** any tracks on that repo currently carrying `rollbackInfo != null` (since code on `main` + hotfix patch restores production delivery!) → transition them to `RELEASED` (`publishedVersion = hotfixVersion`, `rollbackInfo = null`).
  - In `BRANCH_RELEASE` mode, set `repository.needsBackMerge = true` and emit `HOTFIX_PUBLISHED` (and `BACK_MERGE_REQUIRED` note) via `IIMNotificationSender`.

### 2.3 Version Rollback (`POST /api/releases/:releaseId/rollback`)
- Only `PUBLISHED` releases can be rolled back (return `409 INVALID_STATE_TRANSITION` otherwise).
- Mark release `status = 'ROLLED_BACK'`, `rolledBackAt = now`, `rollbackReason = reason`, `rolledBackToVersion = targetVersion` (previous `PUBLISHED` release on the same repo, or `null` if none).
- Update `repository.latestPublishedVersion = targetVersion`.
- For every repo track whose `publishedReleaseId === release.id`:
  - Transition `status` from `RELEASED` → `MERGED` (code remains merged in Git, awaiting hotfix/re-release).
  - Clear `publishedReleaseId = null`, `publishedVersion = null`, `publishedAt = null`.
  - Populate `rollbackInfo = { rolledBackFromVersion: release.version, rolledBackToVersion: targetVersion, reason, occurredAt }`.
- Re-aggregate parent `Requirement` statuses via `aggregateRequirementStatus` and send a `red` Feishu alert card (`RELEASE_ROLLED_BACK`) via `IIMNotificationSender`.

---

## 3. Required OOP / Interface Abstractions (Backend Assessment Focus)

Backend (`apps/server`) MUST cleanly separate and expose these three architectural abstractions:
1. **Git Webhook Abstraction (`IGitWebhookAdapter`)**:
   - `NormalizedWebhookAdapter`: validates and passes through `GitWebhookEventSchema`.
   - `GitLabWebhookAdapter`: translates `GitLabRawWebhookSchema` (`push`, `tag_push`, `merge_request`, `pipeline`) into `GitWebhookEvent[]`.
2. **Release Workflow Strategy (`IReleaseWorkflowStrategy`)**:
   - `TrunkBasedReleaseStrategy` and `BranchReleaseStrategy` dispatched by `repo.workflowMode`.
3. **IM Notification Abstraction (`IIMNotificationSender`)**:
   - Interface method `send(payload: IMMessagePayload): Promise<IMNotificationRecord>`.
   - Default injected implementation `FeishuAuditDryRunSender`: constructs rich Feishu interactive card payloads (`FeishuInteractiveCard`) and persists them to the `im_notifications` table (`deliveryMode: 'DRY_RUN_RECORDED'`) without external network calls.

---

## 4. REST API Contract Summary

All endpoints return HTTP JSON matching `ApiResponse<T>` (`{ success: true, data: T }` or `{ success: false, error: { code, message, details? } }`).

| Method | Path | Request / Query Schema | Response Data Schema |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | — | `HealthResponseDataSchema` |
| `GET` | `/api/businesses` | — | `BusinessSummarySchema[]` |
| `POST` | `/api/businesses` | `CreateBusinessRequestSchema` | `BusinessDetailSchema` (201) |
| `GET` | `/api/businesses/:businessId` | — | `BusinessDetailSchema` |
| `PATCH` | `/api/businesses/:businessId` | `UpdateBusinessRequestSchema` | `BusinessDetailSchema` |
| `POST` | `/api/businesses/:businessId/repositories` | `CreateRepositoryInputSchema` | `RepositorySchema` (201) |
| `GET` | `/api/businesses/:businessId/requirements` | `ListRequirementsQuerySchema` | `RequirementSummarySchema[]` |
| `POST` | `/api/businesses/:businessId/requirements` | `CreateRequirementRequestSchema` | `RequirementDetailSchema` (201) |
| `GET` | `/api/requirements/:requirementId` | — | `RequirementDetailSchema` |
| `GET` | `/api/businesses/:businessId/releases` | `ListReleasesQuerySchema` | `ReleaseSummarySchema[]` |
| `GET` | `/api/releases/:releaseId` | — | `ReleaseDetailSchema` |
| `POST` | `/api/releases/:releaseId/rollback` | `RollbackReleaseRequestSchema` | `RollbackReleaseResultSchema` |
| `POST` | `/api/webhooks/git` | `GitWebhookEventSchema` | `WebhookIngestResultSchema` |
| `POST` | `/api/webhooks/gitlab/:repoId` | `GitLabRawWebhookSchema` | `WebhookIngestResultSchema` |
| `GET` | `/api/businesses/:businessId/webhook-events` | — | `GitEventTimelineItemSchema[]` |
| `GET` | `/api/businesses/:businessId/notifications` | — | `IMNotificationRecordSchema[]` |
| `GET` | `/api/simulator/playbooks` | — | `DemoPlaybookSchema[]` |
| `POST` | `/api/simulator/reset` | — | `{ resetAt, businesses }` |
