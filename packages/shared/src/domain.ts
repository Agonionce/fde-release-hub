import { z } from 'zod';

/**
 * 5 Canonical Requirement Statuses strictly matching the problem specification:
 * 开发中 -> 测试中 -> 待合入 -> 已合入 -> 已发布
 */
export const RequirementStatusSchema = z.enum([
  'DEVELOPING',
  'TESTING',
  'PENDING_MERGE',
  'MERGED',
  'RELEASED',
]);
export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;

export const REQUIREMENT_STATUS_META: Record<
  RequirementStatus,
  { rank: number; label: string; description: string }
> = {
  DEVELOPING: {
    rank: 1,
    label: '开发中',
    description: '已创建需求或开发分支，编码进行中（或存在草稿/未就绪 MR）',
  },
  TESTING: {
    rank: 2,
    label: '测试中',
    description: '已发起正式 MR，正在进行 CI 流水线构建测试或 QA 验证',
  },
  PENDING_MERGE: {
    rank: 3,
    label: '待合入',
    description: 'CI 检查通过且 Code Review 已批准，等待合入目标分支',
  },
  MERGED: {
    rank: 4,
    label: '已合入',
    description: '所有关联 MR 已合入主干/发布分支，等待版本正式发布（或版本回滚后待重发）',
  },
  RELEASED: {
    rank: 5,
    label: '已发布',
    description: '所属代码已随正式版本（Tag / Release 分支 / Hotfix）完成线上发布',
  },
};

export const WorkflowModeSchema = z.enum(['TRUNK_BASED', 'BRANCH_RELEASE']);
export type WorkflowMode = z.infer<typeof WorkflowModeSchema>;

export const GitPlatformSchema = z.enum(['GITLAB', 'GITHUB', 'GENERIC_GIT']);
export type GitPlatform = z.infer<typeof GitPlatformSchema>;

export const RequirementPrioritySchema = z.enum(['P0', 'P1', 'P2']);
export type RequirementPriority = z.infer<typeof RequirementPrioritySchema>;

export const CIStatusSchema = z.enum(['PENDING', 'RUNNING', 'SUCCESS', 'FAILED']);
export type CIStatus = z.infer<typeof CIStatusSchema>;

export const ReviewStatusSchema = z.enum(['PENDING', 'APPROVED', 'CHANGES_REQUESTED']);
export type ReviewStatus = z.infer<typeof ReviewStatusSchema>;

export const MergeRequestStateSchema = z.enum(['OPEN', 'MERGED', 'CLOSED']);
export type MergeRequestState = z.infer<typeof MergeRequestStateSchema>;

export const ReleaseTypeSchema = z.enum(['TRUNK_TAG', 'RELEASE_BRANCH', 'HOTFIX']);
export type ReleaseType = z.infer<typeof ReleaseTypeSchema>;

export const ReleaseStatusSchema = z.enum(['IN_PROGRESS', 'PUBLISHED', 'ROLLED_BACK']);
export type ReleaseStatus = z.infer<typeof ReleaseStatusSchema>;

export const IMProviderTypeSchema = z.enum(['FEISHU', 'SLACK', 'GENERIC_WEBHOOK']);
export type IMProviderType = z.infer<typeof IMProviderTypeSchema>;

export const IMTriggerEventTypeSchema = z.enum([
  'REQUIREMENT_STATUS_CHANGED',
  'RELEASE_PUBLISHED',
  'RELEASE_ROLLED_BACK',
  'HOTFIX_PUBLISHED',
  'BACK_MERGE_REQUIRED',
  'BACK_MERGE_COMPLETED',
]);
export type IMTriggerEventType = z.infer<typeof IMTriggerEventTypeSchema>;

export const RepositoryWorkflowConfigSchema = z.object({
  /** Main integration branch: 'main' for TRUNK_BASED, 'develop' for BRANCH_RELEASE */
  trunkBranch: z.string().min(1).default('main'),
  /** Production stable branch: 'main' (used in BRANCH_RELEASE & hotfixes) */
  stableBranch: z.string().min(1).default('main'),
  /** Prefix for release branches in BRANCH_RELEASE mode, e.g. 'release/' -> 'release/1.2.0' */
  releaseBranchPrefix: z.string().min(1).default('release/'),
  /** Prefix for hotfix branches cut from stableBranch, e.g. 'hotfix/' -> 'hotfix/1.2.1' */
  hotfixBranchPrefix: z.string().min(1).default('hotfix/'),
  /** Regex matching release tags, e.g. 'build-261217.1' or 'v1.2.0' */
  tagPattern: z
    .string()
    .min(1)
    .default('^(?:build-\\d{6}\\.\\d+|v?\\d+\\.\\d+\\.\\d+(?:-[A-Za-z0-9.]+)?)$'),
});
export type RepositoryWorkflowConfig = z.infer<typeof RepositoryWorkflowConfigSchema>;

export const DEFAULT_TRUNK_WORKFLOW_CONFIG: RepositoryWorkflowConfig = {
  trunkBranch: 'main',
  stableBranch: 'main',
  releaseBranchPrefix: 'release/',
  hotfixBranchPrefix: 'hotfix/',
  tagPattern: '^build-\\d{6}\\.\\d+$',
};

export const DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG: RepositoryWorkflowConfig = {
  trunkBranch: 'develop',
  stableBranch: 'main',
  releaseBranchPrefix: 'release/',
  hotfixBranchPrefix: 'hotfix/',
  tagPattern: '^v?\\d+\\.\\d+\\.\\d+(?:-[A-Za-z0-9.]+)?$',
};

export const BusinessIMConfigSchema = z.object({
  provider: IMProviderTypeSchema.default('FEISHU'),
  targetName: z.string().min(1).default('研发发布协同群'),
  webhookUrl: z.string().optional(),
  enabledEvents: z.array(IMTriggerEventTypeSchema).default([
    'REQUIREMENT_STATUS_CHANGED',
    'RELEASE_PUBLISHED',
    'RELEASE_ROLLED_BACK',
    'HOTFIX_PUBLISHED',
    'BACK_MERGE_REQUIRED',
    'BACK_MERGE_COMPLETED',
  ]),
});
export type BusinessIMConfig = z.infer<typeof BusinessIMConfigSchema>;

export const RepositorySchema = z.object({
  id: z.string(),
  businessId: z.string(),
  name: z.string(),
  platform: GitPlatformSchema,
  repoUrl: z.string(),
  workflowMode: WorkflowModeSchema,
  workflowConfig: RepositoryWorkflowConfigSchema,
  /** True in BRANCH_RELEASE mode when stableBranch has new hotfix/release commits not yet back-merged into trunkBranch */
  needsBackMerge: z.boolean().default(false),
  lastBackMergedAt: z.string().nullable().default(null),
  latestPublishedVersion: z.string().nullable().default(null),
  createdAt: z.string(),
});
export type Repository = z.infer<typeof RepositorySchema>;

export const BusinessSummarySchema = z.object({
  id: z.string(),
  key: z.string().regex(/^[A-Z][A-Z0-9]{1,9}$/),
  name: z.string(),
  description: z.string(),
  imConfig: BusinessIMConfigSchema,
  repoCount: z.number().int().nonnegative(),
  requirementCount: z.number().int().nonnegative(),
  releasedRequirementCount: z.number().int().nonnegative(),
  rollbackAlertCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type BusinessSummary = z.infer<typeof BusinessSummarySchema>;

export const BusinessDetailSchema = BusinessSummarySchema.extend({
  repositories: z.array(RepositorySchema),
});
export type BusinessDetail = z.infer<typeof BusinessDetailSchema>;

export const RollbackInfoSchema = z.object({
  rolledBackFromVersion: z.string(),
  rolledBackToVersion: z.string().nullable(),
  reason: z.string(),
  occurredAt: z.string(),
});
export type RollbackInfo = z.infer<typeof RollbackInfoSchema>;

export const MergeRequestRecordSchema = z.object({
  id: z.string(),
  externalMrId: z.string(),
  repoId: z.string(),
  repoName: z.string(),
  title: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  state: MergeRequestStateSchema,
  isDraft: z.boolean().default(false),
  ciStatus: CIStatusSchema,
  reviewStatus: ReviewStatusSchema,
  labels: z.array(z.string()).default([]),
  author: z.string(),
  mergeCommitSha: z.string().nullable().default(null),
  isBackMerge: z.boolean().default(false),
  mergedAt: z.string().nullable().default(null),
  updatedAt: z.string(),
});
export type MergeRequestRecord = z.infer<typeof MergeRequestRecordSchema>;

export const BranchRecordSchema = z.object({
  id: z.string(),
  repoId: z.string(),
  repoName: z.string(),
  name: z.string(),
  baseBranch: z.string(),
  headSha: z.string(),
  author: z.string(),
  createdAt: z.string(),
});
export type BranchRecord = z.infer<typeof BranchRecordSchema>;

export const RequirementRepoTrackSummarySchema = z.object({
  id: z.string(),
  requirementId: z.string(),
  repoId: z.string(),
  repoName: z.string(),
  workflowMode: WorkflowModeSchema,
  status: RequirementStatusSchema,
  activeBranch: z.string().nullable(),
  latestMr: MergeRequestRecordSchema.nullable(),
  /** Active currently-live release version for this repo track (answers Q2 per repo) */
  publishedVersion: z.string().nullable(),
  publishedReleaseId: z.string().nullable(),
  publishedAt: z.string().nullable(),
  /** In-progress release candidate version (e.g. '1.2.0' while release/1.2.0 is cut but not yet published) */
  candidateVersion: z.string().nullable(),
  /** Populated when a previously published version was rolled back and awaits hotfix/re-release */
  rollbackInfo: RollbackInfoSchema.nullable(),
  updatedAt: z.string(),
});
export type RequirementRepoTrackSummary = z.infer<typeof RequirementRepoTrackSummarySchema>;

export const PublishedVersionAttributionSchema = z.object({
  repoId: z.string(),
  repoName: z.string(),
  releaseId: z.string(),
  version: z.string(),
  releaseType: ReleaseTypeSchema,
  releaseStatus: ReleaseStatusSchema,
  releasedAt: z.string(),
});
export type PublishedVersionAttribution = z.infer<typeof PublishedVersionAttributionSchema>;

export const RequirementSummarySchema = z.object({
  id: z.string(),
  businessId: z.string(),
  key: z.string(),
  title: z.string(),
  description: z.string(),
  owner: z.string(),
  priority: RequirementPrioritySchema,
  /** Shortest-plank aggregated status across all associated repo tracks (answers Q1) */
  status: RequirementStatusSchema,
  hasRollbackAlert: z.boolean(),
  tracks: z.array(RequirementRepoTrackSummarySchema),
  /** Currently active published version attributions across repos (answers Q2) */
  publishedVersions: z.array(PublishedVersionAttributionSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RequirementSummary = z.infer<typeof RequirementSummarySchema>;

export const GitEventTimelineItemSchema = z.object({
  id: z.string(),
  businessId: z.string(),
  repoId: z.string(),
  repoName: z.string(),
  eventType: z.string(),
  summary: z.string(),
  actor: z.string(),
  requirementKeys: z.array(z.string()),
  statusBefore: RequirementStatusSchema.nullable().optional(),
  statusAfter: RequirementStatusSchema.nullable().optional(),
  payload: z.record(z.unknown()),
  createdAt: z.string(),
});
export type GitEventTimelineItem = z.infer<typeof GitEventTimelineItemSchema>;

export const RequirementDetailSchema = RequirementSummarySchema.extend({
  branches: z.array(BranchRecordSchema),
  mergeRequests: z.array(MergeRequestRecordSchema),
  /** Includes both currently active AND historical rolled-back releases for full traceability */
  releaseHistory: z.array(PublishedVersionAttributionSchema),
  timeline: z.array(GitEventTimelineItemSchema),
});
export type RequirementDetail = z.infer<typeof RequirementDetailSchema>;

export const ReleaseRequirementItemSchema = z.object({
  requirementId: z.string(),
  key: z.string(),
  title: z.string(),
  owner: z.string(),
  priority: RequirementPrioritySchema,
  overallStatus: RequirementStatusSchema,
  repoTrackStatus: RequirementStatusSchema,
  mergeRequestTitle: z.string().nullable(),
  sourceBranch: z.string().nullable(),
});
export type ReleaseRequirementItem = z.infer<typeof ReleaseRequirementItemSchema>;

export const ReleaseSummarySchema = z.object({
  id: z.string(),
  businessId: z.string(),
  repoId: z.string(),
  repoName: z.string(),
  version: z.string(),
  releaseType: ReleaseTypeSchema,
  status: ReleaseStatusSchema,
  branchName: z.string().nullable(),
  tagName: z.string().nullable(),
  commitSha: z.string(),
  notes: z.string(),
  /** True once release/* -> main has merged (or always true for TRUNK_TAG) */
  mergedToStable: z.boolean(),
  /** True once stableBranch has been back-merged to trunkBranch in BRANCH_RELEASE mode */
  backMergedToTrunk: z.boolean(),
  rolledBackToVersion: z.string().nullable(),
  rollbackReason: z.string().nullable(),
  /** Requirements delivered in this version (answers Q3) */
  requirements: z.array(ReleaseRequirementItemSchema),
  createdAt: z.string(),
  publishedAt: z.string().nullable(),
  rolledBackAt: z.string().nullable(),
});
export type ReleaseSummary = z.infer<typeof ReleaseSummarySchema>;

export const ReleaseDetailSchema = ReleaseSummarySchema.extend({
  mergeRequests: z.array(MergeRequestRecordSchema),
});
export type ReleaseDetail = z.infer<typeof ReleaseDetailSchema>;
