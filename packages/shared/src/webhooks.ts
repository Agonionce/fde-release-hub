import { z } from 'zod';
import {
  CIStatusSchema,
  GitPlatformSchema,
  ReviewStatusSchema,
} from './domain';

/**
 * Abstract Normalized Git Webhook Events
 * Decouples business domain engine from vendor-specific GitHub / GitLab webhook schemas.
 * Concrete vendor adapters (e.g. GitLabWebhookAdapter, GitHubWebhookAdapter) normalize raw payloads into this union.
 */

export const BaseGitWebhookFieldsSchema = z.object({
  repoId: z.string().min(1),
  actor: z.string().min(1).default('developer'),
  occurredAt: z.string().optional(),
});

export const BranchCreatedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('branch.created'),
  branchName: z.string().min(1),
  baseBranch: z.string().min(1).default('main'),
  headSha: z.string().min(4).default('a1b2c3d4'),
});
export type BranchCreatedWebhookEvent = z.infer<typeof BranchCreatedWebhookEventSchema>;

export const CommitPushedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('commit.pushed'),
  branchName: z.string().min(1),
  commitSha: z.string().min(4).default('e5f6a7b8'),
  commitMessage: z.string().min(1),
});
export type CommitPushedWebhookEvent = z.infer<typeof CommitPushedWebhookEventSchema>;

export const MergeRequestOpenedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('mr.opened'),
  externalMrId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(''),
  sourceBranch: z.string().min(1),
  targetBranch: z.string().min(1),
  isDraft: z.boolean().default(false),
  ciStatus: CIStatusSchema.default('RUNNING'),
  reviewStatus: ReviewStatusSchema.default('PENDING'),
  labels: z.array(z.string()).default([]),
});
export type MergeRequestOpenedWebhookEvent = z.infer<typeof MergeRequestOpenedWebhookEventSchema>;

export const MergeRequestUpdatedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('mr.updated'),
  externalMrId: z.string().min(1),
  title: z.string().optional(),
  isDraft: z.boolean().optional(),
  ciStatus: CIStatusSchema.optional(),
  reviewStatus: ReviewStatusSchema.optional(),
  labels: z.array(z.string()).optional(),
});
export type MergeRequestUpdatedWebhookEvent = z.infer<typeof MergeRequestUpdatedWebhookEventSchema>;

export const MergeRequestMergedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('mr.merged'),
  externalMrId: z.string().min(1),
  title: z.string().optional(),
  sourceBranch: z.string().min(1),
  targetBranch: z.string().min(1),
  mergeCommitSha: z.string().min(4).default('99c0ffee'),
});
export type MergeRequestMergedWebhookEvent = z.infer<typeof MergeRequestMergedWebhookEventSchema>;

export const TagPushedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('tag.pushed'),
  tagName: z.string().min(1),
  targetBranch: z.string().min(1).default('main'),
  commitSha: z.string().min(4).default('77ab12cd'),
  message: z.string().default(''),
});
export type TagPushedWebhookEvent = z.infer<typeof TagPushedWebhookEventSchema>;

export const ReleasePublishedWebhookEventSchema = BaseGitWebhookFieldsSchema.extend({
  eventType: z.literal('release.published'),
  version: z.string().min(1),
  branchName: z.string().min(1),
  tagName: z.string().optional(),
  commitSha: z.string().min(4).default('88ef34ab'),
  notes: z.string().default(''),
});
export type ReleasePublishedWebhookEvent = z.infer<typeof ReleasePublishedWebhookEventSchema>;

export const GitWebhookEventSchema = z.discriminatedUnion('eventType', [
  BranchCreatedWebhookEventSchema,
  CommitPushedWebhookEventSchema,
  MergeRequestOpenedWebhookEventSchema,
  MergeRequestUpdatedWebhookEventSchema,
  MergeRequestMergedWebhookEventSchema,
  TagPushedWebhookEventSchema,
  ReleasePublishedWebhookEventSchema,
]);
export type GitWebhookEvent = z.infer<typeof GitWebhookEventSchema>;

export type GitWebhookEventType = GitWebhookEvent['eventType'];

/**
 * GitLab Raw Webhook subset schema (Merge Request Hook / Tag Push Hook / Push Hook)
 * Used by GitLabWebhookAdapter to demonstrate multi-platform webhook adaptation.
 */
export const GitLabRawWebhookSchema = z.object({
  object_kind: z.enum(['push', 'tag_push', 'merge_request', 'pipeline']),
  user_name: z.string().optional(),
  ref: z.string().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
  checkout_sha: z.string().optional(),
  message: z.string().optional(),
  commits: z
    .array(
      z.object({
        id: z.string(),
        message: z.string(),
      })
    )
    .optional(),
  object_attributes: z
    .object({
      iid: z.union([z.number(), z.string()]).optional(),
      title: z.string().optional(),
      description: z.string().optional(),
      source_branch: z.string().optional(),
      target_branch: z.string().optional(),
      state: z.string().optional(),
      action: z.string().optional(),
      work_in_progress: z.boolean().optional(),
      draft: z.boolean().optional(),
      merge_commit_sha: z.string().optional(),
      detailed_merge_status: z.string().optional(),
      approved: z.boolean().optional(),
      head_pipeline_status: z.string().optional(),
      status: z.string().optional(),
    })
    .optional(),
  labels: z.array(z.object({ title: z.string() })).optional(),
});
export type GitLabRawWebhook = z.infer<typeof GitLabRawWebhookSchema>;

/**
 * Abstract Git Webhook Adapter Interface (Requirement #1)
 */
export interface IGitWebhookAdapter<TRawPayload = unknown> {
  readonly platform: z.infer<typeof GitPlatformSchema>;
  normalize(repoId: string, rawPayload: TRawPayload): GitWebhookEvent[];
}
