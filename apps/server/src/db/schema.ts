import { relations } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import type {
  BusinessIMConfig, CIStatus, FeishuInteractiveCard, GitPlatform, IMNotificationRecord,
  MergeRequestState, ReleaseStatus, ReleaseType, RepositoryWorkflowConfig,
  RequirementPriority, RequirementStatus, ReviewStatus, RollbackInfo, WorkflowMode,
} from '@fde/shared';

export const businesses = sqliteTable('businesses', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  name: text().notNull(),
  description: text().notNull(),
  imConfig: text({ mode: 'json' }).$type<BusinessIMConfig>().notNull(),
  createdAt: text().notNull(),
});

const businessId = () => text().notNull().references(() => businesses.id, { onDelete: 'cascade' });

export const repositories = sqliteTable('repositories', {
  id: text().primaryKey(),
  businessId: businessId(),
  name: text().notNull(),
  platform: text().$type<GitPlatform>().notNull(),
  repoUrl: text().notNull(),
  workflowMode: text().$type<WorkflowMode>().notNull(),
  workflowConfig: text({ mode: 'json' }).$type<RepositoryWorkflowConfig>().notNull(),
  needsBackMerge: integer({ mode: 'boolean' }).notNull(),
  lastBackMergedAt: text(),
  latestPublishedVersion: text(),
  createdAt: text().notNull(),
}, t => [unique().on(t.businessId, t.name)]);

const repoId = () => text().notNull().references(() => repositories.id, { onDelete: 'cascade' });

export const requirements = sqliteTable('requirements', {
  id: text().primaryKey(),
  businessId: businessId(),
  key: text().notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  owner: text().notNull(),
  priority: text().$type<RequirementPriority>().notNull(),
  status: text().$type<RequirementStatus>().notNull(),
  hasRollbackAlert: integer({ mode: 'boolean' }).notNull(),
  createdAt: text().notNull(),
  updatedAt: text().notNull(),
}, t => [index('requirements_business_status').on(t.businessId, t.status)]);

export const branches = sqliteTable('branches', {
  id: text().primaryKey(),
  repoId: repoId(),
  repoName: text().notNull(),
  name: text().notNull(),
  baseBranch: text().notNull(),
  headSha: text().notNull(),
  author: text().notNull(),
  createdAt: text().notNull(),
}, t => [unique().on(t.repoId, t.name)]);

export const mergeRequests = sqliteTable('merge_requests', {
  id: text().primaryKey(),
  externalMrId: text().notNull(),
  repoId: repoId(),
  repoName: text().notNull(),
  title: text().notNull(),
  sourceBranch: text().notNull(),
  targetBranch: text().notNull(),
  state: text().$type<MergeRequestState>().notNull(),
  isDraft: integer({ mode: 'boolean' }).notNull(),
  ciStatus: text().$type<CIStatus>().notNull(),
  reviewStatus: text().$type<ReviewStatus>().notNull(),
  labels: text({ mode: 'json' }).$type<string[]>().notNull(),
  author: text().notNull(),
  mergeCommitSha: text(),
  isBackMerge: integer({ mode: 'boolean' }).notNull(),
  mergedAt: text(),
  updatedAt: text().notNull(),
}, t => [unique().on(t.repoId, t.externalMrId)]);

export const releases = sqliteTable('releases', {
  id: text().primaryKey(),
  businessId: businessId(),
  repoId: repoId(),
  repoName: text().notNull(),
  version: text().notNull(),
  releaseType: text().$type<ReleaseType>().notNull(),
  status: text().$type<ReleaseStatus>().notNull(),
  branchName: text(),
  tagName: text(),
  commitSha: text().notNull(),
  notes: text().notNull(),
  mergedToStable: integer({ mode: 'boolean' }).notNull(),
  backMergedToTrunk: integer({ mode: 'boolean' }).notNull(),
  rolledBackToVersion: text(),
  rollbackReason: text(),
  createdAt: text().notNull(),
  publishedAt: text(),
  rolledBackAt: text(),
}, t => [unique().on(t.repoId, t.version), index('releases_business').on(t.businessId)]);

export const tracks = sqliteTable('requirement_repo_tracks', {
  id: text().primaryKey(),
  requirementId: text().notNull().references(() => requirements.id, { onDelete: 'cascade' }),
  repoId: repoId(),
  status: text().$type<RequirementStatus>().notNull(),
  activeBranch: text(),
  latestMrId: text().references(() => mergeRequests.id),
  publishedReleaseId: text().references(() => releases.id),
  candidateVersion: text(),
  rollbackInfo: text({ mode: 'json' }).$type<RollbackInfo>(),
  updatedAt: text().notNull(),
}, t => [unique().on(t.requirementId, t.repoId), index('tracks_repo_status').on(t.repoId, t.status)]);

const trackId = () => text().notNull().references(() => tracks.id, { onDelete: 'cascade' });
const mrId = () => text().notNull().references(() => mergeRequests.id, { onDelete: 'cascade' });
const releaseId = () => text().notNull().references(() => releases.id, { onDelete: 'cascade' });

export const trackBranches = sqliteTable('track_branches', {
  trackId: trackId(),
  branchId: text().notNull().references(() => branches.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.trackId, t.branchId] })]);

export const trackMrs = sqliteTable('track_merge_requests', {
  trackId: trackId(),
  mrId: mrId(),
}, t => [primaryKey({ columns: [t.trackId, t.mrId] }), index('mr_tracks').on(t.mrId)]);

// Keep the source at cut/publish time even when a later patch changes the track's latest MR.
export const releaseTracks = sqliteTable('release_tracks', {
  releaseId: releaseId(),
  trackId: trackId(),
  mergeRequestTitle: text(),
  sourceBranch: text(),
}, t => [primaryKey({ columns: [t.releaseId, t.trackId] }), index('track_releases').on(t.trackId)]);

export const releaseMrs = sqliteTable('release_merge_requests', {
  releaseId: releaseId(),
  mrId: mrId(),
}, t => [primaryKey({ columns: [t.releaseId, t.mrId] })]);

export const events = sqliteTable('git_events', {
  id: text().primaryKey(),
  businessId: businessId(),
  repoId: repoId(),
  repoName: text().notNull(),
  eventType: text().notNull(),
  summary: text().notNull(),
  actor: text().notNull(),
  requirementKeys: text({ mode: 'json' }).$type<string[]>().notNull(),
  statusBefore: text().$type<RequirementStatus>(),
  statusAfter: text().$type<RequirementStatus>(),
  payload: text({ mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  createdAt: text().notNull(),
}, t => [index('events_business_time').on(t.businessId, t.createdAt)]);

export const notifications = sqliteTable('im_notifications', {
  id: text().primaryKey(),
  businessId: businessId(),
  businessName: text().notNull(),
  provider: text().$type<IMNotificationRecord['provider']>().notNull(),
  targetName: text().notNull(),
  webhookUrl: text(),
  triggerEvent: text().$type<IMNotificationRecord['triggerEvent']>().notNull(),
  requirementKeys: text({ mode: 'json' }).$type<string[]>().notNull(),
  releaseVersion: text(),
  card: text({ mode: 'json' }).$type<FeishuInteractiveCard>().notNull(),
  deliveryMode: text().$type<IMNotificationRecord['deliveryMode']>().notNull(),
  sentAt: text().notNull(),
}, t => [index('notifications_business_time').on(t.businessId, t.sentAt)]);

export const requirementRelations = relations(requirements, ({ many }) => ({
  tracks: many(tracks),
}));

export const trackRelations = relations(tracks, ({ one }) => ({
  requirement: one(requirements, { fields: [tracks.requirementId], references: [requirements.id] }),
  repo: one(repositories, { fields: [tracks.repoId], references: [repositories.id] }),
  latestMr: one(mergeRequests, { fields: [tracks.latestMrId], references: [mergeRequests.id] }),
  publication: one(releases, { fields: [tracks.publishedReleaseId], references: [releases.id] }),
}));

export const releaseRelations = relations(releases, ({ many }) => ({
  items: many(releaseTracks),
}));

export const releaseTrackRelations = relations(releaseTracks, ({ one }) => ({
  release: one(releases, { fields: [releaseTracks.releaseId], references: [releases.id] }),
  track: one(tracks, { fields: [releaseTracks.trackId], references: [tracks.id] }),
}));

export type Business = typeof businesses.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Track = typeof tracks.$inferSelect;
export type Release = typeof releases.$inferSelect;
