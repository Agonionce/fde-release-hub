import { z } from 'zod';
import {
  BusinessDetailSchema,
  BusinessIMConfigSchema,
  BusinessSummarySchema,
  GitEventTimelineItemSchema,
  GitPlatformSchema,
  ReleaseDetailSchema,
  ReleaseStatusSchema,
  ReleaseSummarySchema,
  RepositorySchema,
  RepositoryWorkflowConfigSchema,
  RequirementDetailSchema,
  RequirementPrioritySchema,
  RequirementStatusSchema,
  RequirementSummarySchema,
  WorkflowModeSchema,
} from './domain';
import { IMNotificationRecordSchema } from './im';
import { GitLabRawWebhookSchema, GitWebhookEventSchema } from './webhooks';

/**
 * Standard API Error & Success Envelope
 */
export const ApiErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'INVALID_STATE_TRANSITION',
  'WEBHOOK_ADAPTER_ERROR',
  'INTERNAL_ERROR',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export function createSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
  });
}

export type ApiSuccessEnvelope<T> = {
  success: true;
  data: T;
};

export type ApiResponse<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;

/**
 * 1. Health Endpoint
 */
export const HealthResponseDataSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string(),
});
export type HealthResponseData = z.infer<typeof HealthResponseDataSchema>;

/**
 * 2. Business & Quick Onboarding Contracts
 */
export const CreateRepositoryInputSchema = z.object({
  name: z.string().min(1).max(80),
  platform: GitPlatformSchema.default('GITLAB'),
  repoUrl: z.string().min(1).default('https://gitlab.internal/org/repo'),
  workflowMode: WorkflowModeSchema,
  workflowConfig: RepositoryWorkflowConfigSchema.optional(),
});
export type CreateRepositoryInput = z.infer<typeof CreateRepositoryInputSchema>;

export const CreateBusinessRequestSchema = z.object({
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, '业务标识需为 2~10 位大写字母或数字，例如 PAY'),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(''),
  imConfig: BusinessIMConfigSchema.optional(),
  /** Quick onboarding: bind 1..N repositories in a single step */
  repositories: z.array(CreateRepositoryInputSchema).default([]),
});
export type CreateBusinessRequest = z.infer<typeof CreateBusinessRequestSchema>;

export const UpdateBusinessRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  imConfig: BusinessIMConfigSchema.optional(),
});
export type UpdateBusinessRequest = z.infer<typeof UpdateBusinessRequestSchema>;

/**
 * 3. Requirement Contracts (Answers Q1 & Q2)
 */
export const ListRequirementsQuerySchema = z.object({
  status: RequirementStatusSchema.optional(),
  repoId: z.string().optional(),
  search: z.string().optional(),
  onlyAlerts: z.coerce.boolean().optional(),
});
export type ListRequirementsQuery = z.infer<typeof ListRequirementsQuerySchema>;

export const CreateRequirementRequestSchema = z.object({
  /** Optional custom key (e.g. 'PAY-109'); auto-generated sequentially if omitted */
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}-\d+$/)
    .optional(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  owner: z.string().trim().min(1).max(60).default('Product Manager'),
  priority: RequirementPrioritySchema.default('P1'),
  /** Expected repositories involved in this requirement (initializes tracks for multi-repo shortest-plank tracking) */
  expectedRepoIds: z.array(z.string()).default([]),
});
export type CreateRequirementRequest = z.infer<typeof CreateRequirementRequestSchema>;

/**
 * 4. Release & Rollback Contracts (Answers Q3 & Bonus Rollback)
 */
export const ListReleasesQuerySchema = z.object({
  repoId: z.string().optional(),
  status: ReleaseStatusSchema.optional(),
});
export type ListReleasesQuery = z.infer<typeof ListReleasesQuerySchema>;

export const RollbackReleaseRequestSchema = z.object({
  /** Optional specific historical release to roll back to; defaults to previous PUBLISHED release on the same repo */
  targetReleaseId: z.string().optional(),
  reason: z.string().trim().min(1).max(500),
  operator: z.string().trim().min(1).max(60).default('Release Manager'),
});
export type RollbackReleaseRequest = z.infer<typeof RollbackReleaseRequestSchema>;

export const RollbackReleaseResultSchema = z.object({
  rolledBackRelease: ReleaseDetailSchema,
  activeTargetVersion: z.string().nullable(),
  affectedRequirements: z.array(RequirementSummarySchema),
  notificationsSent: z.array(IMNotificationRecordSchema),
});
export type RollbackReleaseResult = z.infer<typeof RollbackReleaseResultSchema>;

/**
 * 5. Git Webhook Ingestion & Interactive Simulator Playbook Contracts
 */
export const WebhookIngestResultSchema = z.object({
  eventIds: z.array(z.string()),
  processedCount: z.number().int().nonnegative(),
  summary: z.string(),
  affectedRequirements: z.array(RequirementSummarySchema),
  affectedRelease: ReleaseSummarySchema.nullable(),
  notificationsSent: z.array(IMNotificationRecordSchema),
});
export type WebhookIngestResult = z.infer<typeof WebhookIngestResultSchema>;

export const PlaybookStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  title: z.string(),
  description: z.string(),
  expectedOutcome: z.string(),
  action: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('WEBHOOK'),
      event: GitWebhookEventSchema,
    }),
    z.object({
      kind: z.literal('ROLLBACK_LATEST_RELEASE'),
      repoId: z.string(),
      reason: z.string(),
    }),
  ]),
});
export type PlaybookStep = z.infer<typeof PlaybookStepSchema>;

export const DemoPlaybookSchema = z.object({
  id: z.string(),
  businessId: z.string(),
  title: z.string(),
  badge: z.string(),
  description: z.string(),
  steps: z.array(PlaybookStepSchema),
});
export type DemoPlaybook = z.infer<typeof DemoPlaybookSchema>;

/**
 * Canonical REST API Endpoint Catalog
 */
export const API_CONTRACT = {
  health: {
    method: 'GET',
    path: '/api/health',
    response: HealthResponseDataSchema,
  },
  listBusinesses: {
    method: 'GET',
    path: '/api/businesses',
    response: z.array(BusinessSummarySchema),
  },
  createBusiness: {
    method: 'POST',
    path: '/api/businesses',
    body: CreateBusinessRequestSchema,
    response: BusinessDetailSchema,
  },
  getBusiness: {
    method: 'GET',
    path: '/api/businesses/:businessId',
    response: BusinessDetailSchema,
  },
  updateBusiness: {
    method: 'PATCH',
    path: '/api/businesses/:businessId',
    body: UpdateBusinessRequestSchema,
    response: BusinessDetailSchema,
  },
  addRepository: {
    method: 'POST',
    path: '/api/businesses/:businessId/repositories',
    body: CreateRepositoryInputSchema,
    response: RepositorySchema,
  },
  listRequirements: {
    method: 'GET',
    path: '/api/businesses/:businessId/requirements',
    query: ListRequirementsQuerySchema,
    response: z.array(RequirementSummarySchema),
  },
  createRequirement: {
    method: 'POST',
    path: '/api/businesses/:businessId/requirements',
    body: CreateRequirementRequestSchema,
    response: RequirementDetailSchema,
  },
  getRequirement: {
    method: 'GET',
    path: '/api/requirements/:requirementId',
    response: RequirementDetailSchema,
  },
  listReleases: {
    method: 'GET',
    path: '/api/businesses/:businessId/releases',
    query: ListReleasesQuerySchema,
    response: z.array(ReleaseSummarySchema),
  },
  getRelease: {
    method: 'GET',
    path: '/api/releases/:releaseId',
    response: ReleaseDetailSchema,
  },
  rollbackRelease: {
    method: 'POST',
    path: '/api/releases/:releaseId/rollback',
    body: RollbackReleaseRequestSchema,
    response: RollbackReleaseResultSchema,
  },
  ingestNormalizedWebhook: {
    method: 'POST',
    path: '/api/webhooks/git',
    body: GitWebhookEventSchema,
    response: WebhookIngestResultSchema,
  },
  ingestGitLabWebhook: {
    method: 'POST',
    path: '/api/webhooks/gitlab/:repoId',
    body: GitLabRawWebhookSchema,
    response: WebhookIngestResultSchema,
  },
  listWebhookEvents: {
    method: 'GET',
    path: '/api/businesses/:businessId/webhook-events',
    response: z.array(GitEventTimelineItemSchema),
  },
  listNotifications: {
    method: 'GET',
    path: '/api/businesses/:businessId/notifications',
    response: z.array(IMNotificationRecordSchema),
  },
  listPlaybooks: {
    method: 'GET',
    path: '/api/simulator/playbooks',
    response: z.array(DemoPlaybookSchema),
  },
  resetDemoData: {
    method: 'POST',
    path: '/api/simulator/reset',
    response: z.object({
      resetAt: z.string(),
      businesses: z.array(BusinessSummarySchema),
    }),
  },
} as const;
