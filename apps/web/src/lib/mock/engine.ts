import {
  aggregateRequirementStatus,
  classifyBranchRole,
  compareRequirementStatus,
  computeSingleMrStatus,
  CreateBusinessRequestSchema,
  CreateRepositoryInputSchema,
  CreateRequirementRequestSchema,
  DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG,
  DEFAULT_TRUNK_WORKFLOW_CONFIG,
  DEMO_BUSINESSES,
  DEMO_NOTIFICATIONS,
  DEMO_PLAYBOOKS,
  DEMO_RELEASES,
  DEMO_REQUIREMENTS,
  DEMO_WEBHOOK_TIMELINE,
  extractRequirementKeys,
  extractVersionFromBranch,
  GitLabRawWebhookSchema,
  GitWebhookEventSchema,
  isBackMergeMR,
  matchesReleaseTagPattern,
  REQUIREMENT_STATUS_META,
  RollbackReleaseRequestSchema,
  type BranchRecord,
  type BusinessDetail,
  type BusinessSummary,
  type CreateRepositoryInput,
  type DemoPlaybook,
  type FeishuCardColor,
  type GitEventTimelineItem,
  type GitWebhookEvent,
  type IMNotificationRecord,
  type IMTriggerEventType,
  type ListReleasesQuery,
  type ListRequirementsQuery,
  type MergeRequestRecord,
  type PublishedVersionAttribution,
  type ReleaseDetail,
  type ReleaseRequirementItem,
  type ReleaseSummary,
  type ReleaseType,
  type Repository,
  type RepositoryWorkflowConfig,
  type RequirementDetail,
  type RequirementRepoTrackSummary,
  type RequirementStatus,
  type RequirementSummary,
  type RollbackInfo,
  type RollbackReleaseResult,
  type WebhookIngestResult,
  type WorkflowMode,
} from '@fde/shared';
import type { ZodError } from 'zod';
import { ApiClientError } from '../api-error';
import { normalizeGitLabWebhook } from './gitlab-adapter';

/**
 * In-memory implementation of the REST contract (`docs/ARCHITECTURE_AND_CONTRACT.md` §2–§4)
 * powering `apiClient` when `VITE_API_MOCK=true`. It lets the frontend worktree exercise every
 * mutation (onboarding, webhooks, playbooks, rollback) without the backend. It is seeded from the
 * `@fde/shared` DEMO_* fixtures and reuses the shared state-machine primitives.
 *
 * Real (non-mock) mode never touches this module.
 */

type StoredBusiness = Omit<
  BusinessDetail,
  'repoCount' | 'requirementCount' | 'releasedRequirementCount' | 'rollbackAlertCount' | 'repositories'
>;

interface StoredRequirement {
  id: string;
  businessId: string;
  key: string;
  title: string;
  description: string;
  owner: string;
  priority: RequirementSummary['priority'];
  createdAt: string;
  updatedAt: string;
}

interface StoredTrack {
  id: string;
  requirementId: string;
  repoId: string;
  status: RequirementStatus;
  activeBranch: string | null;
  publishedVersion: string | null;
  publishedReleaseId: string | null;
  publishedAt: string | null;
  candidateVersion: string | null;
  rollbackInfo: RollbackInfo | null;
  updatedAt: string;
}

interface StoredMergeRequest {
  record: MergeRequestRecord;
  description: string;
  requirementIds: string[];
}

interface StoredBranch {
  record: BranchRecord;
  requirementIds: string[];
}

interface StoredRelease extends Omit<ReleaseSummary, 'requirements'> {
  requirementIds: string[];
  mrIds: string[];
}

interface Db {
  businesses: StoredBusiness[];
  repositories: Repository[];
  requirements: StoredRequirement[];
  tracks: StoredTrack[];
  mergeRequests: StoredMergeRequest[];
  branches: StoredBranch[];
  releases: StoredRelease[];
  notifications: IMNotificationRecord[];
  events: GitEventTimelineItem[];
}

interface EventContext {
  business: StoredBusiness;
  repo: Repository;
  actor: string;
  occurredAt: string;
  before: Map<string, RequirementStatus>;
  keys: Set<string>;
  touched: Set<string>;
  release: StoredRelease | null;
  releaseCoversStatus: boolean;
  notifications: IMNotificationRecord[];
  summary: string;
}

const FOOTER = 'FDE Release Hub · Feishu IM Adapter (Dry-Run Audit)';

let idSeq = 0;
function createId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}${idSeq.toString(36)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/i, '');
}

function statusLabel(status: RequirementStatus): string {
  return REQUIREMENT_STATUS_META[status].label;
}

function validationError(error: ZodError, message = '请求参数校验失败'): ApiClientError {
  const first = error.issues[0];
  const detail = first ? `${first.path.join('.') || '参数'}：${first.message}` : '';
  return new ApiClientError(
    'VALIDATION_ERROR',
    detail ? `${message}（${detail}）` : message,
    400,
    error.issues
  );
}

function notFound(message: string): ApiClientError {
  return new ApiClientError('NOT_FOUND', message, 404);
}

function conflict(message: string): ApiClientError {
  return new ApiClientError('CONFLICT', message, 409);
}

function minStatus(statuses: RequirementStatus[]): RequirementStatus {
  return statuses.reduce((min, s) => (compareRequirementStatus(s, min) < 0 ? s : min));
}

function defaultConfig(mode: WorkflowMode): RepositoryWorkflowConfig {
  return clone(mode === 'TRUNK_BASED' ? DEFAULT_TRUNK_WORKFLOW_CONFIG : DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG);
}

function seedDb(): Db {
  const db: Db = {
    businesses: [],
    repositories: [],
    requirements: [],
    tracks: [],
    mergeRequests: [],
    branches: [],
    releases: [],
    notifications: clone(DEMO_NOTIFICATIONS),
    events: clone(DEMO_WEBHOOK_TIMELINE),
  };

  for (const biz of clone(DEMO_BUSINESSES)) {
    const {
      repositories,
      repoCount: _repoCount,
      requirementCount: _requirementCount,
      releasedRequirementCount: _released,
      rollbackAlertCount: _alerts,
      ...rest
    } = biz;
    db.businesses.push(rest);
    db.repositories.push(...repositories);
  }

  for (const req of clone(DEMO_REQUIREMENTS)) {
    db.requirements.push({
      id: req.id,
      businessId: req.businessId,
      key: req.key,
      title: req.title,
      description: req.description,
      owner: req.owner,
      priority: req.priority,
      createdAt: req.createdAt,
      updatedAt: req.updatedAt,
    });
    const mrs = [...req.mergeRequests, ...req.tracks.flatMap((t) => (t.latestMr ? [t.latestMr] : []))];
    for (const mr of mrs) {
      const existing = db.mergeRequests.find((m) => m.record.id === mr.id);
      if (existing) {
        if (!existing.requirementIds.includes(req.id)) existing.requirementIds.push(req.id);
      } else {
        db.mergeRequests.push({ record: mr, description: '', requirementIds: [req.id] });
      }
    }
    for (const track of req.tracks) {
      db.tracks.push({
        id: track.id,
        requirementId: track.requirementId,
        repoId: track.repoId,
        status: track.status,
        activeBranch: track.activeBranch,
        publishedVersion: track.publishedVersion,
        publishedReleaseId: track.publishedReleaseId,
        publishedAt: track.publishedAt,
        candidateVersion: track.candidateVersion,
        rollbackInfo: track.rollbackInfo,
        updatedAt: track.updatedAt,
      });
    }
    for (const branch of req.branches) {
      const existing = db.branches.find((b) => b.record.id === branch.id);
      if (existing) {
        if (!existing.requirementIds.includes(req.id)) existing.requirementIds.push(req.id);
      } else {
        db.branches.push({ record: branch, requirementIds: [req.id] });
      }
    }
  }

  for (const rel of clone(DEMO_RELEASES)) {
    const { requirements, mergeRequests, ...rest } = rel;
    const requirementIds = requirements.map((r) => r.requirementId);
    const mrIds = mergeRequests.map((m) => m.id);
    if (mrIds.length === 0) {
      for (const stored of db.mergeRequests) {
        if (
          stored.record.repoId === rel.repoId &&
          stored.record.state === 'MERGED' &&
          stored.requirementIds.some((id) => requirementIds.includes(id))
        ) {
          mrIds.push(stored.record.id);
        }
      }
    }
    db.releases.push({ ...rest, requirementIds, mrIds });
  }

  return db;
}

export class MockReleaseHubEngine {
  private db: Db = seedDb();

  reset(): { resetAt: string; businesses: BusinessSummary[] } {
    this.db = seedDb();
    return { resetAt: nowIso(), businesses: this.listBusinesses() };
  }

  // ---------------------------------------------------------------------------
  // Read model projections
  // ---------------------------------------------------------------------------

  private repo(repoId: string): Repository {
    const repo = this.db.repositories.find((r) => r.id === repoId);
    if (!repo) throw notFound(`仓库 ${repoId} 不存在`);
    return repo;
  }

  private business(businessId: string): StoredBusiness {
    const biz = this.db.businesses.find((b) => b.id === businessId);
    if (!biz) throw notFound(`业务 ${businessId} 不存在`);
    return biz;
  }

  private tracksOf(requirementId: string): StoredTrack[] {
    return this.db.tracks.filter((t) => t.requirementId === requirementId);
  }

  private currentStatus(requirementId: string): RequirementStatus {
    return aggregateRequirementStatus(this.tracksOf(requirementId)).status;
  }

  private latestMrFor(requirementId: string, repoId: string): MergeRequestRecord | null {
    const candidates = this.db.mergeRequests
      .filter(
        (m) =>
          m.record.repoId === repoId &&
          !m.record.isBackMerge &&
          m.requirementIds.includes(requirementId)
      )
      .map((m) => m.record)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return candidates[0] ?? null;
  }

  private attribution(release: StoredRelease): PublishedVersionAttribution {
    return {
      repoId: release.repoId,
      repoName: release.repoName,
      releaseId: release.id,
      version: release.version,
      releaseType: release.releaseType,
      releaseStatus: release.status,
      releasedAt: release.publishedAt ?? release.createdAt,
    };
  }

  private toTrackSummary(track: StoredTrack): RequirementRepoTrackSummary {
    const repo = this.repo(track.repoId);
    return {
      ...track,
      repoName: repo.name,
      workflowMode: repo.workflowMode,
      latestMr: this.latestMrFor(track.requirementId, track.repoId),
    };
  }

  private toRequirementSummary(req: StoredRequirement): RequirementSummary {
    const tracks = this.tracksOf(req.id)
      .map((t) => this.toTrackSummary(t))
      .sort((a, b) => a.repoName.localeCompare(b.repoName));
    const { status, hasRollbackAlert } = aggregateRequirementStatus(tracks);
    const publishedVersions = tracks.flatMap((t) => {
      if (!t.publishedReleaseId) return [];
      const release = this.db.releases.find((r) => r.id === t.publishedReleaseId);
      return release ? [this.attribution(release)] : [];
    });
    return { ...req, status, hasRollbackAlert, tracks, publishedVersions };
  }

  private toRequirementDetail(req: StoredRequirement): RequirementDetail {
    const summary = this.toRequirementSummary(req);
    const branches = this.db.branches
      .filter((b) => b.requirementIds.includes(req.id))
      .map((b) => b.record)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const mergeRequests = this.db.mergeRequests
      .filter((m) => m.requirementIds.includes(req.id))
      .map((m) => m.record)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const releaseHistory = this.db.releases
      .filter((r) => r.status !== 'IN_PROGRESS' && r.requirementIds.includes(req.id))
      .map((r) => this.attribution(r))
      .sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
    const timeline = this.db.events
      .filter((e) => e.businessId === req.businessId && e.requirementKeys.includes(req.key))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return clone({ ...summary, branches, mergeRequests, releaseHistory, timeline });
  }

  private toReleaseSummary(release: StoredRelease): ReleaseSummary {
    const { requirementIds, mrIds, ...rest } = release;
    const requirements: ReleaseRequirementItem[] = requirementIds.flatMap((reqId) => {
      const req = this.db.requirements.find((r) => r.id === reqId);
      if (!req) return [];
      const track = this.db.tracks.find(
        (t) => t.requirementId === reqId && t.repoId === release.repoId
      );
      const releaseMr = this.db.mergeRequests
        .filter((m) => mrIds.includes(m.record.id) && m.requirementIds.includes(reqId))
        .map((m) => m.record)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      const mr = releaseMr ?? this.latestMrFor(reqId, release.repoId);
      return [
        {
          requirementId: req.id,
          key: req.key,
          title: req.title,
          owner: req.owner,
          priority: req.priority,
          overallStatus: this.currentStatus(req.id),
          repoTrackStatus: track?.status ?? 'DEVELOPING',
          mergeRequestTitle: mr?.title ?? null,
          sourceBranch: mr?.sourceBranch ?? track?.activeBranch ?? null,
        },
      ];
    });
    return clone({ ...rest, requirements });
  }

  private toReleaseDetail(release: StoredRelease): ReleaseDetail {
    const mergeRequests = this.db.mergeRequests
      .filter((m) => release.mrIds.includes(m.record.id))
      .map((m) => m.record);
    return clone({ ...this.toReleaseSummary(release), mergeRequests });
  }

  private toBusinessSummary(biz: StoredBusiness): BusinessSummary {
    const reqs = this.db.requirements
      .filter((r) => r.businessId === biz.id)
      .map((r) => aggregateRequirementStatus(this.tracksOf(r.id)));
    return clone({
      ...biz,
      repoCount: this.db.repositories.filter((r) => r.businessId === biz.id).length,
      requirementCount: reqs.length,
      releasedRequirementCount: reqs.filter((r) => r.status === 'RELEASED').length,
      rollbackAlertCount: reqs.filter((r) => r.hasRollbackAlert).length,
    });
  }

  // ---------------------------------------------------------------------------
  // Businesses & repositories
  // ---------------------------------------------------------------------------

  listBusinesses(): BusinessSummary[] {
    return this.db.businesses.map((b) => this.toBusinessSummary(b));
  }

  getBusiness(businessId: string): BusinessDetail {
    const biz = this.business(businessId);
    return clone({
      ...this.toBusinessSummary(biz),
      repositories: this.db.repositories.filter((r) => r.businessId === biz.id),
    });
  }

  createBusiness(input: unknown): BusinessDetail {
    const parsed = CreateBusinessRequestSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error);
    const data = parsed.data;
    if (this.db.businesses.some((b) => b.key === data.key)) {
      throw conflict(`业务标识 ${data.key} 已存在`);
    }
    const names = new Set<string>();
    for (const repo of data.repositories) {
      if (names.has(repo.name)) throw conflict(`仓库 ${repo.name} 重复绑定`);
      names.add(repo.name);
    }
    const now = nowIso();
    const biz: StoredBusiness = {
      id: createId('biz'),
      key: data.key,
      name: data.name,
      description: data.description,
      imConfig: data.imConfig ?? {
        provider: 'FEISHU',
        targetName: `${data.name}研发发布群`,
        enabledEvents: [
          'REQUIREMENT_STATUS_CHANGED',
          'RELEASE_PUBLISHED',
          'RELEASE_ROLLED_BACK',
          'HOTFIX_PUBLISHED',
          'BACK_MERGE_REQUIRED',
          'BACK_MERGE_COMPLETED',
        ],
      },
      createdAt: now,
    };
    this.db.businesses.push(biz);
    for (const repo of data.repositories) {
      this.insertRepository(biz.id, repo);
    }
    return this.getBusiness(biz.id);
  }

  updateBusiness(businessId: string, input: { name?: string; description?: string; imConfig?: StoredBusiness['imConfig'] }): BusinessDetail {
    const biz = this.business(businessId);
    if (input.name !== undefined) biz.name = input.name;
    if (input.description !== undefined) biz.description = input.description;
    if (input.imConfig !== undefined) biz.imConfig = input.imConfig;
    return this.getBusiness(businessId);
  }

  private insertRepository(businessId: string, input: CreateRepositoryInput): Repository {
    const repo: Repository = {
      id: createId('repo'),
      businessId,
      name: input.name,
      platform: input.platform,
      repoUrl: input.repoUrl,
      workflowMode: input.workflowMode,
      workflowConfig: input.workflowConfig ?? defaultConfig(input.workflowMode),
      needsBackMerge: false,
      lastBackMergedAt: null,
      latestPublishedVersion: null,
      createdAt: nowIso(),
    };
    this.db.repositories.push(repo);
    return repo;
  }

  addRepository(businessId: string, input: unknown): Repository {
    this.business(businessId);
    const parsed = CreateRepositoryInputSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error);
    if (
      this.db.repositories.some(
        (r) => r.businessId === businessId && r.name === parsed.data.name
      )
    ) {
      throw conflict(`仓库 ${parsed.data.name} 已绑定到该业务`);
    }
    return clone(this.insertRepository(businessId, parsed.data));
  }

  // ---------------------------------------------------------------------------
  // Requirements
  // ---------------------------------------------------------------------------

  listRequirements(businessId: string, query: ListRequirementsQuery = {}): RequirementSummary[] {
    this.business(businessId);
    const search = query.search?.trim().toLowerCase();
    return this.db.requirements
      .filter((r) => r.businessId === businessId)
      .map((r) => this.toRequirementSummary(r))
      .filter((r) => (query.status ? r.status === query.status : true))
      .filter((r) => (query.repoId ? r.tracks.some((t) => t.repoId === query.repoId) : true))
      .filter((r) => (query.onlyAlerts ? r.hasRollbackAlert : true))
      .filter((r) => {
        if (!search) return true;
        const haystack = [
          r.key,
          r.title,
          r.owner,
          r.description,
          ...r.tracks.flatMap((t) => [t.repoName, t.activeBranch ?? '', t.publishedVersion ?? '']),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((r) => clone(r));
  }

  createRequirement(businessId: string, input: unknown): RequirementDetail {
    const biz = this.business(businessId);
    const parsed = CreateRequirementRequestSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error);
    const data = parsed.data;
    const existingKeys = this.db.requirements.filter((r) => r.businessId === businessId);
    let key = data.key;
    if (key) {
      if (!key.startsWith(`${biz.key}-`)) {
        throw new ApiClientError('VALIDATION_ERROR', `需求编号需以 ${biz.key}- 开头`, 400);
      }
      if (existingKeys.some((r) => r.key === key)) throw conflict(`需求编号 ${key} 已存在`);
    } else {
      const max = existingKeys.reduce((acc, r) => {
        const n = Number(r.key.split('-')[1]);
        return Number.isFinite(n) ? Math.max(acc, n) : acc;
      }, 100);
      key = `${biz.key}-${max + 1}`;
    }
    for (const repoId of data.expectedRepoIds) {
      const repo = this.db.repositories.find((r) => r.id === repoId);
      if (!repo || repo.businessId !== businessId) {
        throw new ApiClientError('VALIDATION_ERROR', `仓库 ${repoId} 不属于该业务`, 400);
      }
    }
    const now = nowIso();
    const req: StoredRequirement = {
      id: createId('req'),
      businessId,
      key,
      title: data.title,
      description: data.description,
      owner: data.owner,
      priority: data.priority,
      createdAt: now,
      updatedAt: now,
    };
    this.db.requirements.push(req);
    for (const repoId of new Set(data.expectedRepoIds)) {
      this.db.tracks.push(this.newTrack(req.id, repoId, now));
    }
    return this.toRequirementDetail(req);
  }

  getRequirement(requirementId: string): RequirementDetail {
    const req = this.db.requirements.find((r) => r.id === requirementId);
    if (!req) throw notFound(`需求 ${requirementId} 不存在`);
    return this.toRequirementDetail(req);
  }

  private newTrack(requirementId: string, repoId: string, now: string): StoredTrack {
    return {
      id: createId('trk'),
      requirementId,
      repoId,
      status: 'DEVELOPING',
      activeBranch: null,
      publishedVersion: null,
      publishedReleaseId: null,
      publishedAt: null,
      candidateVersion: null,
      rollbackInfo: null,
      updatedAt: now,
    };
  }

  // ---------------------------------------------------------------------------
  // Releases & rollback
  // ---------------------------------------------------------------------------

  listReleases(businessId: string, query: ListReleasesQuery = {}): ReleaseSummary[] {
    this.business(businessId);
    return this.db.releases
      .filter((r) => r.businessId === businessId)
      .filter((r) => (query.repoId ? r.repoId === query.repoId : true))
      .filter((r) => (query.status ? r.status === query.status : true))
      .sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt))
      .map((r) => this.toReleaseSummary(r));
  }

  getRelease(releaseId: string): ReleaseDetail {
    const release = this.db.releases.find((r) => r.id === releaseId);
    if (!release) throw notFound(`版本 ${releaseId} 不存在`);
    return this.toReleaseDetail(release);
  }

  rollbackRelease(releaseId: string, input: unknown): RollbackReleaseResult {
    const parsed = RollbackReleaseRequestSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error, '回滚参数校验失败');
    const release = this.db.releases.find((r) => r.id === releaseId);
    if (!release) throw notFound(`版本 ${releaseId} 不存在`);
    if (release.status !== 'PUBLISHED') {
      throw new ApiClientError(
        'INVALID_STATE_TRANSITION',
        `仅「已发布」版本可回滚，${release.repoName} ${release.version} 当前为 ${release.status}`,
        409
      );
    }
    const repo = this.repo(release.repoId);
    const business = this.business(release.businessId);
    const peers = this.db.releases.filter(
      (r) => r.repoId === release.repoId && r.status === 'PUBLISHED' && r.id !== release.id
    );
    let target: StoredRelease | undefined;
    if (parsed.data.targetReleaseId) {
      target = peers.find((r) => r.id === parsed.data.targetReleaseId);
      if (!target) {
        throw new ApiClientError('VALIDATION_ERROR', '目标版本必须是同仓库的其他已发布版本', 400);
      }
    } else {
      const releasedAt = release.publishedAt ?? release.createdAt;
      target = peers
        .filter((r) => (r.publishedAt ?? r.createdAt) < releasedAt)
        .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0];
    }
    const targetVersion = target?.version ?? null;
    const occurredAt = nowIso();
    const before = this.snapshot(business.id);

    release.status = 'ROLLED_BACK';
    release.rolledBackAt = occurredAt;
    release.rollbackReason = parsed.data.reason;
    release.rolledBackToVersion = targetVersion;
    if (repo.latestPublishedVersion === release.version) {
      repo.latestPublishedVersion = targetVersion;
    }

    const touched = new Set<string>();
    for (const track of this.db.tracks.filter((t) => t.publishedReleaseId === release.id)) {
      track.status = 'MERGED';
      track.publishedReleaseId = null;
      track.publishedVersion = null;
      track.publishedAt = null;
      track.rollbackInfo = {
        rolledBackFromVersion: release.version,
        rolledBackToVersion: targetVersion,
        reason: parsed.data.reason,
        occurredAt,
      };
      track.updatedAt = occurredAt;
      touched.add(track.requirementId);
    }
    const affected = [...touched].flatMap((id) => {
      const req = this.db.requirements.find((r) => r.id === id);
      if (!req) return [];
      req.updatedAt = occurredAt;
      return [req];
    });
    const keys = affected.map((r) => r.key);

    const notifications: IMNotificationRecord[] = [];
    const card = this.notify(business, 'RELEASE_ROLLED_BACK', {
      requirementKeys: keys,
      releaseVersion: release.version,
      headerTitle: `🚨 版本紧急回滚：${repo.name} ${release.version}`,
      headerTemplate: 'red',
      subtitle: `${business.name} · 操作人 ${parsed.data.operator}`,
      markdownContent: `**${repo.name}** 线上版本 **${release.version}** 已回滚${
        targetVersion ? `至 **${targetVersion}**` : '（无更早已发布版本）'
      }。受影响需求 ${keys.length ? keys.map((k) => `**${k}**`).join('、') : '无'} 由「已发布」退回「已合入」，待 Hotfix 或重新发版。`,
      fields: [
        { label: '回滚版本', value: `${release.version} → ${targetVersion ?? '—'}` },
        { label: '回滚原因', value: parsed.data.reason },
        { label: '影响需求', value: keys.length ? keys.join('、') : '无' },
      ],
    });
    if (card) notifications.push(card);

    this.db.events.push({
      id: createId('evt'),
      businessId: business.id,
      repoId: repo.id,
      repoName: repo.name,
      eventType: 'release.rolled_back',
      summary: `${parsed.data.operator} 回滚 ${repo.name} ${release.version}${
        targetVersion ? ` → ${targetVersion}` : ''
      }：${parsed.data.reason}`,
      actor: parsed.data.operator,
      requirementKeys: keys,
      statusBefore: affected[0] ? before.get(affected[0].id) ?? null : null,
      statusAfter: affected[0] ? this.currentStatus(affected[0].id) : null,
      payload: { releaseId: release.id, version: release.version, targetVersion, reason: parsed.data.reason },
      createdAt: occurredAt,
    });

    return {
      rolledBackRelease: this.toReleaseDetail(release),
      activeTargetVersion: targetVersion,
      affectedRequirements: affected.map((r) => clone(this.toRequirementSummary(r))),
      notificationsSent: clone(notifications),
    };
  }

  // ---------------------------------------------------------------------------
  // Timeline, notifications, simulator
  // ---------------------------------------------------------------------------

  listWebhookEvents(businessId: string): GitEventTimelineItem[] {
    this.business(businessId);
    return clone(
      this.db.events
        .filter((e) => e.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
  }

  listNotifications(businessId: string): IMNotificationRecord[] {
    this.business(businessId);
    return clone(
      this.db.notifications
        .filter((n) => n.businessId === businessId)
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    );
  }

  listPlaybooks(): DemoPlaybook[] {
    return clone(DEMO_PLAYBOOKS);
  }

  // ---------------------------------------------------------------------------
  // Webhook ingestion (state machine §2.1 / §2.2)
  // ---------------------------------------------------------------------------

  ingestNormalizedWebhook(input: unknown): WebhookIngestResult {
    const parsed = GitWebhookEventSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error, 'Webhook 事件校验失败');
    return this.processEvents([parsed.data]);
  }

  ingestGitLabWebhook(repoId: string, input: unknown): WebhookIngestResult {
    const repo = this.repo(repoId);
    const parsed = GitLabRawWebhookSchema.safeParse(input);
    if (!parsed.success) throw validationError(parsed.error, 'GitLab Webhook 校验失败');
    const events = normalizeGitLabWebhook(
      repo,
      parsed.data,
      (rid, branch) =>
        this.db.mergeRequests.find(
          (m) => m.record.repoId === rid && m.record.state === 'OPEN' && m.record.sourceBranch === branch
        )?.record,
      (rid, mrId) => this.db.mergeRequests.some((m) => m.record.repoId === rid && m.record.externalMrId === mrId)
    );
    if (events.length === 0) {
      return {
        eventIds: [],
        processedCount: 0,
        summary: 'GitLab 事件已接收，但未匹配到需要处理的变更（如 Pipeline 未关联任何打开的 MR）',
        affectedRequirements: [],
        affectedRelease: null,
        notificationsSent: [],
      };
    }
    return this.processEvents(events);
  }

  private processEvents(events: GitWebhookEvent[]): WebhookIngestResult {
    const eventIds: string[] = [];
    const summaries: string[] = [];
    const affected = new Set<string>();
    const notifications: IMNotificationRecord[] = [];
    let release: StoredRelease | null = null;

    for (const event of events) {
      const ctx = this.processEvent(event);
      const timelineId = createId('evt');
      eventIds.push(timelineId);
      summaries.push(ctx.summary);
      ctx.touched.forEach((id) => affected.add(id));
      notifications.push(...ctx.notifications);
      if (ctx.release) release = ctx.release;

      const keys = [...ctx.keys];
      const first = keys[0]
        ? this.db.requirements.find((r) => r.businessId === ctx.business.id && r.key === keys[0])
        : undefined;
      this.db.events.push({
        id: timelineId,
        businessId: ctx.business.id,
        repoId: ctx.repo.id,
        repoName: ctx.repo.name,
        eventType: event.eventType,
        summary: ctx.summary,
        actor: ctx.actor,
        requirementKeys: keys,
        statusBefore: first ? ctx.before.get(first.id) ?? null : null,
        statusAfter: first ? this.currentStatus(first.id) : null,
        payload: clone(event) as unknown as Record<string, unknown>,
        createdAt: ctx.occurredAt,
      });
    }

    return {
      eventIds,
      processedCount: events.length,
      summary: summaries.join('；'),
      affectedRequirements: [...affected].flatMap((id) => {
        const req = this.db.requirements.find((r) => r.id === id);
        return req ? [clone(this.toRequirementSummary(req))] : [];
      }),
      affectedRelease: release ? this.toReleaseSummary(release) : null,
      notificationsSent: clone(notifications),
    };
  }

  private snapshot(businessId: string): Map<string, RequirementStatus> {
    return new Map(
      this.db.requirements
        .filter((r) => r.businessId === businessId)
        .map((r) => [r.id, this.currentStatus(r.id)] as const)
    );
  }

  private processEvent(event: GitWebhookEvent): EventContext {
    const repo = this.repo(event.repoId);
    const business = this.business(repo.businessId);
    const ctx: EventContext = {
      business,
      repo,
      actor: event.actor,
      occurredAt: event.occurredAt ?? nowIso(),
      before: this.snapshot(business.id),
      keys: new Set(),
      touched: new Set(),
      release: null,
      releaseCoversStatus: false,
      notifications: [],
      summary: '',
    };

    switch (event.eventType) {
      case 'branch.created':
        this.onBranchCreated(ctx, event);
        break;
      case 'commit.pushed':
        this.onCommitPushed(ctx, event);
        break;
      case 'mr.opened':
        this.onMrOpened(ctx, event);
        break;
      case 'mr.updated':
        this.onMrUpdated(ctx, event);
        break;
      case 'mr.merged':
        this.onMrMerged(ctx, event);
        break;
      case 'tag.pushed':
        this.onTagPushed(ctx, event);
        break;
      case 'release.published':
        this.onReleasePublished(ctx, event);
        break;
    }

    this.emitStatusChanges(ctx);
    return ctx;
  }

  private role(repo: Repository, branch: string) {
    return classifyBranchRole(branch, repo.workflowMode, repo.workflowConfig);
  }

  private ensureRequirement(ctx: EventContext, key: string, hint: string): StoredRequirement {
    const existing = this.db.requirements.find(
      (r) => r.businessId === ctx.business.id && r.key === key
    );
    if (existing) return existing;
    const req: StoredRequirement = {
      id: createId('req'),
      businessId: ctx.business.id,
      key,
      title: `${key} · 由 Git 事件自动创建（${hint}）`,
      description: '平台从分支 / MR / 提交信息中识别到未登记的需求编号，已自动建档，避免研发工作游离于管理之外。',
      owner: ctx.actor,
      priority: 'P2',
      createdAt: ctx.occurredAt,
      updatedAt: ctx.occurredAt,
    };
    this.db.requirements.push(req);
    return req;
  }

  private ensureTrack(ctx: EventContext, req: StoredRequirement): StoredTrack {
    let track = this.db.tracks.find((t) => t.requirementId === req.id && t.repoId === ctx.repo.id);
    if (!track) {
      track = this.newTrack(req.id, ctx.repo.id, ctx.occurredAt);
      this.db.tracks.push(track);
    }
    return track;
  }

  private touch(ctx: EventContext, req: StoredRequirement, track?: StoredTrack) {
    req.updatedAt = ctx.occurredAt;
    if (track) track.updatedAt = ctx.occurredAt;
    ctx.keys.add(req.key);
    ctx.touched.add(req.id);
  }

  private linkKeys(ctx: EventContext, texts: string[], hint: string): Array<{ req: StoredRequirement; track: StoredTrack }> {
    return extractRequirementKeys(texts, ctx.business.key).map((key) => {
      const req = this.ensureRequirement(ctx, key, hint);
      const track = this.ensureTrack(ctx, req);
      this.touch(ctx, req, track);
      return { req, track };
    });
  }

  /** Recompute one repo track from its linked feature/hotfix MRs (never downgrades on back-merges). */
  private recomputeTrack(track: StoredTrack, repo: Repository) {
    const mrs = this.db.mergeRequests
      .filter(
        (m) =>
          m.record.repoId === track.repoId &&
          !m.record.isBackMerge &&
          m.requirementIds.includes(track.requirementId)
      )
      .map((m) => m.record);
    const open = mrs.filter((m) => m.state === 'OPEN');
    if (open.length > 0) {
      track.status = minStatus(open.map((m) => computeSingleMrStatus(m)));
      return;
    }
    const integrated = mrs.some((m) => {
      if (m.state !== 'MERGED') return false;
      const role = this.role(repo, m.targetBranch);
      return role === 'TRUNK' || role === 'RELEASE' || role === 'STABLE';
    });
    if (integrated && track.status !== 'RELEASED' && track.status !== 'MERGED') {
      track.status = 'MERGED';
    }
  }

  private upsertBranch(ctx: EventContext, name: string, baseBranch: string, sha: string, reqIds: string[]) {
    const existing = this.db.branches.find((b) => b.record.repoId === ctx.repo.id && b.record.name === name);
    if (existing) {
      for (const id of reqIds) if (!existing.requirementIds.includes(id)) existing.requirementIds.push(id);
      if (sha) existing.record.headSha = sha;
      return;
    }
    this.db.branches.push({
      record: {
        id: createId('br'),
        repoId: ctx.repo.id,
        repoName: ctx.repo.name,
        name,
        baseBranch,
        headSha: sha,
        author: ctx.actor,
        createdAt: ctx.occurredAt,
      },
      requirementIds: [...reqIds],
    });
  }

  private onBranchCreated(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'branch.created' }>) {
    const { repo } = ctx;
    const role = this.role(repo, event.branchName);
    if (role === 'RELEASE' && repo.workflowMode === 'BRANCH_RELEASE') {
      const version = extractVersionFromBranch(event.branchName, repo.workflowConfig);
      let release = this.db.releases.find(
        (r) => r.repoId === repo.id && r.status === 'IN_PROGRESS' && normalizeVersion(r.version) === normalizeVersion(version)
      );
      if (!release) {
        release = {
          id: createId('rel'),
          businessId: ctx.business.id,
          repoId: repo.id,
          repoName: repo.name,
          version,
          releaseType: 'RELEASE_BRANCH',
          status: 'IN_PROGRESS',
          branchName: event.branchName,
          tagName: null,
          commitSha: event.headSha,
          notes: `${event.branchName} 已切出，候选需求冻结中`,
          mergedToStable: false,
          backMergedToTrunk: false,
          rolledBackToVersion: null,
          rollbackReason: null,
          createdAt: ctx.occurredAt,
          publishedAt: null,
          rolledBackAt: null,
          requirementIds: [],
          mrIds: [],
        };
        this.db.releases.push(release);
      }
      const candidates = this.db.tracks.filter(
        (t) => t.repoId === repo.id && t.status === 'MERGED' && !t.publishedReleaseId
      );
      for (const track of candidates) {
        track.candidateVersion = version;
        const req = this.db.requirements.find((r) => r.id === track.requirementId);
        if (req) this.touch(ctx, req, track);
        if (!release.requirementIds.includes(track.requirementId)) release.requirementIds.push(track.requirementId);
      }
      ctx.release = release;
      ctx.summary = `${ctx.actor} 从 ${event.baseBranch} 切出发布分支 ${event.branchName}，锁定 ${candidates.length} 个已合入需求为 ${version} 候选`;
      return;
    }

    if (role === 'FEATURE' || role === 'HOTFIX') {
      const linked = this.linkKeys(ctx, [event.branchName], event.branchName);
      for (const { track } of linked) {
        track.activeBranch = event.branchName;
      }
      this.upsertBranch(ctx, event.branchName, event.baseBranch, event.headSha, linked.map((l) => l.req.id));
      ctx.summary = `${ctx.actor} 基于 ${event.baseBranch} 创建分支 ${event.branchName}${
        linked.length ? `，关联 ${linked.map((l) => l.req.key).join('、')}` : '，未识别到需求编号'
      }`;
      return;
    }

    ctx.summary = `${ctx.actor} 创建分支 ${event.branchName}`;
  }

  private onCommitPushed(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'commit.pushed' }>) {
    const role = this.role(ctx.repo, event.branchName);
    const linked = this.linkKeys(ctx, [event.branchName, event.commitMessage], event.branchName);
    if (role === 'FEATURE' || role === 'HOTFIX') {
      for (const { track } of linked) {
        if (!track.activeBranch) track.activeBranch = event.branchName;
      }
      if (linked.length) {
        this.upsertBranch(ctx, event.branchName, ctx.repo.workflowConfig.trunkBranch, event.commitSha, linked.map((l) => l.req.id));
      }
    }
    const firstLine = event.commitMessage.split('\n')[0] ?? event.commitMessage;
    ctx.summary = `${ctx.actor} 向 ${event.branchName} 推送提交 ${event.commitSha.slice(0, 8)}：${firstLine}`;
  }

  private findMr(repoId: string, externalMrId: string): StoredMergeRequest | undefined {
    return this.db.mergeRequests.find((m) => m.record.repoId === repoId && m.record.externalMrId === externalMrId);
  }

  private isSystemMr(repo: Repository, source: string, target: string): boolean {
    if (isBackMergeMR(source, target, repo.workflowMode, repo.workflowConfig)) return true;
    const role = this.role(repo, source);
    return role === 'RELEASE' || role === 'STABLE' || (role === 'TRUNK' && repo.workflowMode === 'BRANCH_RELEASE');
  }

  private onMrOpened(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'mr.opened' }>) {
    const { repo } = ctx;
    const isBack = isBackMergeMR(event.sourceBranch, event.targetBranch, repo.workflowMode, repo.workflowConfig);
    let stored = this.findMr(repo.id, event.externalMrId);
    const record: MergeRequestRecord = {
      id: stored?.record.id ?? createId('mr'),
      externalMrId: event.externalMrId,
      repoId: repo.id,
      repoName: repo.name,
      title: event.title,
      sourceBranch: event.sourceBranch,
      targetBranch: event.targetBranch,
      state: 'OPEN',
      isDraft: event.isDraft,
      ciStatus: event.ciStatus,
      reviewStatus: event.reviewStatus,
      labels: event.labels,
      author: ctx.actor,
      mergeCommitSha: null,
      isBackMerge: isBack,
      mergedAt: null,
      updatedAt: ctx.occurredAt,
    };
    if (stored) {
      stored.record = record;
      stored.description = event.description;
    } else {
      stored = { record, description: event.description, requirementIds: [] };
      this.db.mergeRequests.push(stored);
    }

    if (this.isSystemMr(repo, event.sourceBranch, event.targetBranch)) {
      ctx.summary = isBack
        ? `${ctx.actor} 发起反合 MR !${event.externalMrId}（${event.sourceBranch} → ${event.targetBranch}），识别为 Back-Merge，不影响需求状态`
        : `${ctx.actor} 发起发布 MR !${event.externalMrId}（${event.sourceBranch} → ${event.targetBranch}）`;
      return;
    }

    const linked = this.linkKeys(ctx, [event.sourceBranch, event.title, event.description], event.sourceBranch);
    for (const { req, track } of linked) {
      if (!stored.requirementIds.includes(req.id)) stored.requirementIds.push(req.id);
      track.activeBranch = event.sourceBranch;
      this.recomputeTrack(track, repo);
    }
    this.upsertBranch(ctx, event.sourceBranch, event.targetBranch, '', linked.map((l) => l.req.id));
    const draft = event.isDraft ? '（草稿）' : '';
    ctx.summary = `${ctx.actor} 发起 MR !${event.externalMrId}${draft}（${event.sourceBranch} → ${event.targetBranch}），CI ${event.ciStatus}`;
  }

  private onMrUpdated(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'mr.updated' }>) {
    const { repo } = ctx;
    const stored = this.findMr(repo.id, event.externalMrId);
    if (!stored) throw notFound(`仓库 ${repo.name} 中不存在 MR !${event.externalMrId}，请先发送 mr.opened`);
    const mr = stored.record;
    if (event.title !== undefined) mr.title = event.title;
    if (event.isDraft !== undefined) mr.isDraft = event.isDraft;
    if (event.ciStatus !== undefined) mr.ciStatus = event.ciStatus;
    if (event.reviewStatus !== undefined) mr.reviewStatus = event.reviewStatus;
    if (event.labels !== undefined) mr.labels = event.labels;
    mr.updatedAt = ctx.occurredAt;

    if (!mr.isBackMerge && !this.isSystemMr(repo, mr.sourceBranch, mr.targetBranch)) {
      if (event.title) {
        for (const { req } of this.linkKeys(ctx, [event.title], mr.sourceBranch)) {
          if (!stored.requirementIds.includes(req.id)) stored.requirementIds.push(req.id);
        }
      }
      for (const reqId of stored.requirementIds) {
        const req = this.db.requirements.find((r) => r.id === reqId);
        const track = this.db.tracks.find((t) => t.requirementId === reqId && t.repoId === repo.id);
        if (!req || !track) continue;
        this.recomputeTrack(track, repo);
        this.touch(ctx, req, track);
      }
    }
    ctx.summary = `${ctx.actor} 更新 MR !${mr.externalMrId}：CI ${mr.ciStatus} · Review ${mr.reviewStatus}${mr.isDraft ? ' · 草稿' : ''}`;
  }

  private onMrMerged(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'mr.merged' }>) {
    const { repo } = ctx;
    const cfg = repo.workflowConfig;
    const isBack = isBackMergeMR(event.sourceBranch, event.targetBranch, repo.workflowMode, cfg);
    let stored = this.findMr(repo.id, event.externalMrId);
    if (!stored) {
      stored = {
        record: {
          id: createId('mr'),
          externalMrId: event.externalMrId,
          repoId: repo.id,
          repoName: repo.name,
          title: event.title ?? `Merge ${event.sourceBranch} into ${event.targetBranch}`,
          sourceBranch: event.sourceBranch,
          targetBranch: event.targetBranch,
          state: 'MERGED',
          isDraft: false,
          ciStatus: 'SUCCESS',
          reviewStatus: 'APPROVED',
          labels: [],
          author: ctx.actor,
          mergeCommitSha: event.mergeCommitSha,
          isBackMerge: isBack,
          mergedAt: ctx.occurredAt,
          updatedAt: ctx.occurredAt,
        },
        description: '',
        requirementIds: [],
      };
      this.db.mergeRequests.push(stored);
    }
    const mr = stored.record;
    if (event.title) mr.title = event.title;
    mr.sourceBranch = event.sourceBranch;
    mr.targetBranch = event.targetBranch;
    mr.state = 'MERGED';
    mr.isDraft = false;
    mr.mergedAt = ctx.occurredAt;
    mr.mergeCommitSha = event.mergeCommitSha;
    mr.isBackMerge = isBack;
    mr.updatedAt = ctx.occurredAt;

    if (isBack) {
      repo.needsBackMerge = false;
      repo.lastBackMergedAt = ctx.occurredAt;
      for (const rel of this.db.releases) {
        if (rel.repoId === repo.id && rel.status !== 'IN_PROGRESS' && !rel.backMergedToTrunk) {
          rel.backMergedToTrunk = true;
        }
      }
      const card = this.notify(ctx.business, 'BACK_MERGE_COMPLETED', {
        requirementKeys: [],
        releaseVersion: repo.latestPublishedVersion,
        headerTitle: `✅ 反合完成：${repo.name} ${event.sourceBranch} → ${event.targetBranch}`,
        headerTemplate: 'turquoise',
        subtitle: `${ctx.business.name} · 分支发布反合同步`,
        markdownContent: `**${repo.name}** 已将 \`${event.sourceBranch}\` 反合回 \`${event.targetBranch}\`（MR !${mr.externalMrId}），待反合标记已清除。反合 MR 中出现的历史需求编号**不会**改变任何需求状态。`,
        fields: [
          { label: '反合 MR', value: `!${mr.externalMrId} ${mr.title}` },
          { label: '线上版本', value: repo.latestPublishedVersion ?? '—' },
        ],
      });
      if (card) ctx.notifications.push(card);
      ctx.summary = `${ctx.actor} 合入反合 MR !${mr.externalMrId}（${event.sourceBranch} → ${event.targetBranch}），${repo.name} 待反合标记已清除，需求状态保持不变`;
      return;
    }

    const sourceRole = this.role(repo, event.sourceBranch);
    const targetRole = this.role(repo, event.targetBranch);

    if (repo.workflowMode === 'BRANCH_RELEASE' && sourceRole === 'RELEASE' && event.targetBranch === cfg.stableBranch) {
      const version = extractVersionFromBranch(event.sourceBranch, cfg);
      const existing = this.db.releases.find(
        (r) => r.repoId === repo.id && normalizeVersion(r.version) === normalizeVersion(version) && r.status === 'PUBLISHED'
      );
      if (existing) {
        existing.mergedToStable = true;
        ctx.release = existing;
        ctx.summary = `${ctx.actor} 将 ${event.sourceBranch} 合入 ${event.targetBranch}，版本 ${existing.version} 已同步到稳定分支`;
        return;
      }
      this.publish(ctx, {
        kind: 'RELEASE_BRANCH',
        version,
        branchName: event.sourceBranch,
        tagName: null,
        commitSha: event.mergeCommitSha,
        notes: `${event.sourceBranch} 合入 ${event.targetBranch} 完成发布`,
        mergedToStable: true,
      });
      ctx.summary = `${ctx.actor} 将 ${event.sourceBranch} 合入 ${event.targetBranch}，${repo.name} ${version} 正式发布`;
      return;
    }

    if (this.isSystemMr(repo, event.sourceBranch, event.targetBranch)) {
      ctx.summary = `${ctx.actor} 合入 MR !${mr.externalMrId}（${event.sourceBranch} → ${event.targetBranch}）`;
      return;
    }

    const linked = this.linkKeys(ctx, [event.sourceBranch, mr.title, stored.description], event.sourceBranch);
    for (const { req } of linked) {
      if (!stored.requirementIds.includes(req.id)) stored.requirementIds.push(req.id);
    }
    for (const reqId of stored.requirementIds) {
      const req = this.db.requirements.find((r) => r.id === reqId);
      const track = this.db.tracks.find((t) => t.requirementId === reqId && t.repoId === repo.id);
      if (!req || !track) continue;
      this.recomputeTrack(track, repo);
      this.touch(ctx, req, track);
    }

    if (targetRole === 'RELEASE') {
      const version = extractVersionFromBranch(event.targetBranch, cfg);
      const release = this.db.releases.find(
        (r) => r.repoId === repo.id && r.status === 'IN_PROGRESS' && normalizeVersion(r.version) === normalizeVersion(version)
      );
      if (release) {
        for (const reqId of stored.requirementIds) {
          const track = this.db.tracks.find((t) => t.requirementId === reqId && t.repoId === repo.id);
          if (track && track.status === 'MERGED') track.candidateVersion = version;
          if (!release.requirementIds.includes(reqId)) release.requirementIds.push(reqId);
        }
        if (!release.mrIds.includes(mr.id)) release.mrIds.push(mr.id);
        ctx.release = release;
      }
    }

    if (repo.workflowMode === 'BRANCH_RELEASE' && sourceRole === 'HOTFIX' && event.targetBranch === cfg.stableBranch) {
      repo.needsBackMerge = true;
    }

    ctx.summary = `${ctx.actor} 合入 MR !${mr.externalMrId}（${event.sourceBranch} → ${event.targetBranch}）${
      targetRole === 'FEATURE' ? '，目标非集成分支，状态不变' : ''
    }`;
  }

  private resolveReleaseKind(repo: Repository, branch: string): ReleaseType {
    const role = this.role(repo, branch);
    if (repo.workflowMode === 'TRUNK_BASED') {
      return role === 'HOTFIX' ? 'HOTFIX' : 'TRUNK_TAG';
    }
    if (role === 'HOTFIX') return 'HOTFIX';
    if (role === 'STABLE' && this.hotfixPendingTracks(repo).length > 0) return 'HOTFIX';
    return 'RELEASE_BRANCH';
  }

  private releasedMrIds(): Set<string> {
    return new Set(this.db.releases.filter((r) => r.status !== 'IN_PROGRESS').flatMap((r) => r.mrIds));
  }

  private hotfixPendingTracks(repo: Repository): StoredTrack[] {
    const released = this.releasedMrIds();
    return this.db.tracks.filter((t) => {
      if (t.repoId !== repo.id || t.status !== 'MERGED' || t.publishedReleaseId) return false;
      if (t.rollbackInfo) return true;
      return this.db.mergeRequests.some(
        (m) =>
          m.record.repoId === repo.id &&
          m.record.state === 'MERGED' &&
          m.requirementIds.includes(t.requirementId) &&
          !released.has(m.record.id) &&
          this.role(repo, m.record.sourceBranch) === 'HOTFIX'
      );
    });
  }

  private onTagPushed(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'tag.pushed' }>) {
    const { repo } = ctx;
    if (!matchesReleaseTagPattern(event.tagName, repo.workflowConfig)) {
      ctx.summary = `${ctx.actor} 推送 Tag ${event.tagName}，不符合发布规范 /${repo.workflowConfig.tagPattern}/，已忽略`;
      return;
    }
    const kind = this.resolveReleaseKind(repo, event.targetBranch);
    const role = this.role(repo, event.targetBranch);
    this.publish(ctx, {
      kind,
      version: event.tagName,
      branchName: event.targetBranch,
      tagName: event.tagName,
      commitSha: event.commitSha,
      notes: event.message || `Tag ${event.tagName} 触发发布`,
      mergedToStable: kind !== 'RELEASE_BRANCH' || role === 'STABLE',
    });
    ctx.summary = `${ctx.actor} 在 ${event.targetBranch} 推送 Tag ${event.tagName}，触发 ${repo.name} 发布`;
  }

  private onReleasePublished(ctx: EventContext, event: Extract<GitWebhookEvent, { eventType: 'release.published' }>) {
    const kind = this.resolveReleaseKind(ctx.repo, event.branchName);
    this.publish(ctx, {
      kind,
      version: event.version,
      branchName: event.branchName,
      tagName: event.tagName ?? null,
      commitSha: event.commitSha,
      notes: event.notes,
      mergedToStable: true,
    });
    ctx.summary = `${ctx.actor} 发布 ${ctx.repo.name} ${event.version}（${event.branchName}）`;
  }

  private publish(
    ctx: EventContext,
    opts: {
      kind: ReleaseType;
      version: string;
      branchName: string;
      tagName: string | null;
      commitSha: string;
      notes: string;
      mergedToStable: boolean;
    }
  ) {
    const { repo, business } = ctx;
    const normalized = normalizeVersion(opts.version);
    if (
      this.db.releases.some(
        (r) => r.repoId === repo.id && r.status === 'PUBLISHED' && normalizeVersion(r.version) === normalized
      )
    ) {
      throw conflict(`${repo.name} 版本 ${opts.version} 已发布，不能重复发布`);
    }

    const repoTracks = this.db.tracks.filter((t) => t.repoId === repo.id);
    const unreleasedMerged = repoTracks.filter((t) => t.status === 'MERGED' && !t.publishedReleaseId);
    let selected: StoredTrack[];
    if (opts.kind === 'HOTFIX') {
      selected = this.hotfixPendingTracks(repo);
    } else if (opts.kind === 'RELEASE_BRANCH') {
      const candidates = unreleasedMerged.filter(
        (t) => t.candidateVersion && normalizeVersion(t.candidateVersion) === normalized
      );
      selected = candidates.length > 0 ? candidates : unreleasedMerged;
    } else {
      selected = unreleasedMerged;
    }

    let release = this.db.releases.find(
      (r) => r.repoId === repo.id && r.status === 'IN_PROGRESS' && normalizeVersion(r.version) === normalized
    );
    if (!release) {
      release = {
        id: createId('rel'),
        businessId: business.id,
        repoId: repo.id,
        repoName: repo.name,
        version: opts.version,
        releaseType: opts.kind,
        status: 'IN_PROGRESS',
        branchName: opts.branchName,
        tagName: opts.tagName,
        commitSha: opts.commitSha,
        notes: opts.notes,
        mergedToStable: false,
        backMergedToTrunk: false,
        rolledBackToVersion: null,
        rollbackReason: null,
        createdAt: ctx.occurredAt,
        publishedAt: null,
        rolledBackAt: null,
        requirementIds: [],
        mrIds: [],
      };
      this.db.releases.push(release);
    }

    const releasedMrs = this.releasedMrIds();
    const selectedReqIds = selected.map((t) => t.requirementId);
    release.version = opts.version;
    release.releaseType = opts.kind;
    release.status = 'PUBLISHED';
    release.tagName = opts.tagName ?? release.tagName;
    release.branchName = opts.branchName;
    release.commitSha = opts.commitSha;
    release.notes = opts.notes || release.notes;
    release.mergedToStable = opts.kind === 'TRUNK_TAG' ? true : opts.mergedToStable;
    release.backMergedToTrunk = repo.workflowMode === 'TRUNK_BASED';
    release.publishedAt = ctx.occurredAt;
    release.requirementIds = [...new Set(selectedReqIds)];
    release.mrIds = [
      ...new Set([
        ...release.mrIds,
        ...this.db.mergeRequests
          .filter(
            (m) =>
              m.record.repoId === repo.id &&
              m.record.state === 'MERGED' &&
              !m.record.isBackMerge &&
              !releasedMrs.has(m.record.id) &&
              m.requirementIds.some((id) => selectedReqIds.includes(id))
          )
          .map((m) => m.record.id),
      ]),
    ];

    for (const track of selected) {
      track.status = 'RELEASED';
      track.publishedVersion = opts.version;
      track.publishedReleaseId = release.id;
      track.publishedAt = ctx.occurredAt;
      track.candidateVersion = null;
      track.rollbackInfo = null;
      const req = this.db.requirements.find((r) => r.id === track.requirementId);
      if (req) this.touch(ctx, req, track);
    }
    // Candidate markers for other versions on this repo stay untouched.
    repo.latestPublishedVersion = opts.version;
    if (repo.workflowMode === 'BRANCH_RELEASE') {
      repo.needsBackMerge = true;
    }
    ctx.release = release;
    ctx.releaseCoversStatus = true;

    const items = selected.flatMap((t) => {
      const req = this.db.requirements.find((r) => r.id === t.requirementId);
      if (!req) return [];
      const tracks = this.tracksOf(req.id);
      const releasedCount = tracks.filter((x) => x.status === 'RELEASED').length;
      return [`${req.key} ${req.title}（${statusLabel(this.currentStatus(req.id))} · ${releasedCount}/${tracks.length} 仓已发布）`];
    });
    const manifest = items.length ? items.join('\n') : '本次发布未包含新的已合入需求';

    if (opts.kind === 'HOTFIX') {
      const card = this.notify(business, 'HOTFIX_PUBLISHED', {
        requirementKeys: selected.flatMap((t) => this.keyOf(t.requirementId)),
        releaseVersion: opts.version,
        headerTitle: `🩹 Hotfix 发布完成：${repo.name} ${opts.version}`,
        headerTemplate: 'orange',
        subtitle: `${business.name} · ${opts.branchName}`,
        markdownContent: `**${repo.name}** 补丁版本 **${opts.version}** 已上线，回滚待重发的需求已恢复为 **已发布**。`,
        fields: [
          { label: '补丁版本', value: opts.version },
          { label: '恢复需求', value: manifest },
        ],
      });
      if (card) ctx.notifications.push(card);
      if (repo.workflowMode === 'BRANCH_RELEASE') {
        const reminder = this.notify(business, 'BACK_MERGE_REQUIRED', {
          requirementKeys: [],
          releaseVersion: opts.version,
          headerTitle: `⚠️ 待反合提醒：${repo.name} ${repo.workflowConfig.stableBranch} → ${repo.workflowConfig.trunkBranch}`,
          headerTemplate: 'yellow',
          subtitle: `${business.name} · Hotfix ${opts.version} 尚未同步回开发主干`,
          markdownContent: `请尽快将 \`${repo.workflowConfig.stableBranch}\` 反合至 \`${repo.workflowConfig.trunkBranch}\`，避免下个版本丢失 Hotfix 修复。`,
          fields: [{ label: '仓库', value: repo.name }],
        });
        if (reminder) ctx.notifications.push(reminder);
      }
      return;
    }

    const isTrunk = opts.kind === 'TRUNK_TAG';
    const card = this.notify(business, 'RELEASE_PUBLISHED', {
      requirementKeys: selected.flatMap((t) => this.keyOf(t.requirementId)),
      releaseVersion: opts.version,
      headerTitle: isTrunk
        ? `🏷️ 主干 Tag 发布成功：${opts.version}`
        : `🚀 版本发布完成：${repo.name} ${opts.version}`,
      headerTemplate: isTrunk ? 'blue' : 'green',
      subtitle: isTrunk
        ? `${business.name} · 主干发布（${opts.branchName}）`
        : `${business.name} · 分支发布（${opts.branchName} → ${repo.workflowConfig.stableBranch}）`,
      markdownContent: `仓库 **${repo.name}** 发布 **${opts.version}**，共交付 **${selected.length}** 项需求。${
        isTrunk ? '' : `发布后请将 \`${repo.workflowConfig.stableBranch}\` 反合至 \`${repo.workflowConfig.trunkBranch}\`。`
      }`,
      fields: [
        { label: isTrunk ? '构建 Tag' : '发布版本', value: opts.version },
        { label: '交付需求', value: manifest },
      ],
    });
    if (card) ctx.notifications.push(card);
  }

  private keyOf(requirementId: string): string[] {
    const req = this.db.requirements.find((r) => r.id === requirementId);
    return req ? [req.key] : [];
  }

  private emitStatusChanges(ctx: EventContext) {
    if (ctx.releaseCoversStatus) return;
    for (const reqId of ctx.touched) {
      const req = this.db.requirements.find((r) => r.id === reqId);
      if (!req) continue;
      const before = ctx.before.get(reqId) ?? null;
      const after = this.currentStatus(reqId);
      if (before === after) continue;
      const tracks = this.tracksOf(reqId).map((t) => this.toTrackSummary(t));
      const released = tracks.filter((t) => t.status === 'RELEASED').length;
      const template: Record<RequirementStatus, FeishuCardColor> = {
        DEVELOPING: 'grey',
        TESTING: 'wathet',
        PENDING_MERGE: 'purple',
        MERGED: 'indigo',
        RELEASED: 'green',
      };
      const card = this.notify(ctx.business, 'REQUIREMENT_STATUS_CHANGED', {
        requirementKeys: [req.key],
        releaseVersion: null,
        headerTitle: `🔄 需求状态流转：${req.key}`,
        headerTemplate: template[after],
        subtitle: `${ctx.business.name} · ${ctx.repo.name}`,
        markdownContent: before
          ? `需求 **${req.key} ${req.title}** 由 **${statusLabel(before)}** 流转为 **${statusLabel(after)}**。`
          : `识别到新需求 **${req.key}**，已自动建档，当前 **${statusLabel(after)}**。`,
        fields: [
          { label: '当前总状态', value: `${statusLabel(after)}（${released}/${tracks.length} 仓已发布）` },
          {
            label: '仓库轨迹',
            value: tracks.map((t) => `${t.repoName}: ${statusLabel(t.status)}`).join(' · ') || '—',
          },
          { label: '触发事件', value: ctx.summary },
        ],
      });
      if (card) ctx.notifications.push(card);
    }
  }

  private notify(
    business: StoredBusiness,
    trigger: IMTriggerEventType,
    input: {
      requirementKeys: string[];
      releaseVersion: string | null;
      headerTitle: string;
      headerTemplate: FeishuCardColor;
      subtitle: string;
      markdownContent: string;
      fields: Array<{ label: string; value: string }>;
    }
  ): IMNotificationRecord | null {
    if (!business.imConfig.enabledEvents.includes(trigger)) return null;
    const record: IMNotificationRecord = {
      id: createId('im'),
      businessId: business.id,
      businessName: business.name,
      provider: business.imConfig.provider,
      targetName: business.imConfig.targetName,
      webhookUrl: business.imConfig.webhookUrl,
      triggerEvent: trigger,
      requirementKeys: input.requirementKeys,
      releaseVersion: input.releaseVersion,
      deliveryMode: 'DRY_RUN_RECORDED',
      sentAt: nowIso(),
      card: {
        headerTitle: input.headerTitle,
        headerTemplate: input.headerTemplate,
        subtitle: input.subtitle,
        markdownContent: input.markdownContent,
        fields: input.fields,
        footerNote: FOOTER,
      },
    };
    this.db.notifications.push(record);
    return record;
  }
}

/** Process-wide singleton used by `apiClient` in mock mode. */
export const mockEngine = new MockReleaseHubEngine();
