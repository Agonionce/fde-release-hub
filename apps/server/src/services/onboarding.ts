import {
  BusinessIMConfigSchema, DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG, DEFAULT_TRUNK_WORKFLOW_CONFIG,
  type BusinessDetail, type CreateBusinessRequest, type CreateRepositoryInput,
  type CreateRequirementRequest, type Repository, type RequirementDetail, type UpdateBusinessRequest,
} from '@fde/shared';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '../db/connection';
import { businesses, repositories, requirements, tracks, type Business, type Track } from '../db/schema';
import { AppError, createId, nowIso } from '../lib/http';
import { getBusiness, getRequirement, requireBusiness } from './queries';

const workflowDefaults = {
  TRUNK_BASED: DEFAULT_TRUNK_WORKFLOW_CONFIG,
  BRANCH_RELEASE: DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG,
};

async function insertRepository(db: DB, businessId: string, input: CreateRepositoryInput) {
  const [repo] = await db.insert(repositories).values({
    ...input,
    id: createId('repo'),
    businessId,
    // defensive-ok: onboarding permits an omitted workflow configuration.
    workflowConfig: input.workflowConfig ?? workflowDefaults[input.workflowMode],
    needsBackMerge: false,
    createdAt: nowIso(),
  }).onConflictDoNothing({ target: [repositories.businessId, repositories.name] }).returning();
  // defensive-ok: a repository name must be unique within this business.
  if (!repo) throw new AppError('CONFLICT', `仓库 ${input.name} 已绑定`, 409);
  return repo;
}

export async function createBusiness(db: DB, input: CreateBusinessRequest): Promise<BusinessDetail> {
  const id = createId('biz');
  const [created] = await db.insert(businesses).values({
    id,
    key: input.key,
    name: input.name,
    description: input.description,
    // defensive-ok: use shared IM defaults when no settings were provided.
    imConfig: input.imConfig ?? BusinessIMConfigSchema.parse({}),
    createdAt: nowIso(),
  }).onConflictDoNothing({ target: businesses.key }).returning({ id: businesses.id });
  // defensive-ok: a duplicate business key conflicts with an existing tenant.
  if (!created) throw new AppError('CONFLICT', `业务标识 ${input.key} 已存在`, 409);
  for (const repo of input.repositories) await insertRepository(db, id, repo);
  return getBusiness(db, id);
}

export async function updateBusiness(
  db: DB, businessId: string, input: UpdateBusinessRequest
): Promise<BusinessDetail> {
  // defensive-ok: an empty PATCH is valid and has no columns to update.
  if (Object.keys(input).length) {
    await db.update(businesses).set(input).where(eq(businesses.id, businessId));
  }
  return getBusiness(db, businessId);
}

export async function addRepository(
  db: DB, businessId: string, input: CreateRepositoryInput
): Promise<Repository> {
  await requireBusiness(db, businessId);
  return insertRepository(db, businessId, input);
}

/** Initialise the same track for manually planned work and new work discovered by Git. */
export function newTrack(requirementId: string, repoId: string, updatedAt: string): Track {
  return {
    id: createId('trk'), requirementId, repoId, updatedAt, status: 'DEVELOPING',
    activeBranch: null, latestMrId: null, publishedReleaseId: null,
    candidateVersion: null, rollbackInfo: null,
  };
}

// Sort decimal strings by digit count, then value, to keep unbounded key suffixes exact.
async function nextKey(db: DB, business: Business) {
  const digits = sql<string>`ltrim(substr(${requirements.key}, ${business.key.length + 2}), '0')`;
  const last = await db.select({ digits }).from(requirements)
    .where(eq(requirements.businessId, business.id))
    .orderBy(desc(sql`length(${digits})`), desc(digits)).limit(1).get();
  // defensive-ok: businesses without requirements start their sequence at 1.
  return `${business.key}-${last ? BigInt(last.digits) + 1n : 1n}`;
}

export async function createRequirement(
  db: DB, businessId: string, input: CreateRequirementRequest
): Promise<RequirementDetail> {
  const business = await requireBusiness(db, businessId);
  // defensive-ok: an omitted requirement key requests sequential allocation.
  const key = input.key ?? await nextKey(db, business);
  // defensive-ok: custom keys must match the business selected by the URL.
  if (!key.startsWith(`${business.key}-`)) {
    throw new AppError('VALIDATION_ERROR', `需求编号必须以 ${business.key}- 开头`);
  }
  const { title, description, owner, priority, expectedRepoIds } = input;
  // defensive-ok: each repository can have only one track for this requirement.
  if (new Set(expectedRepoIds).size !== expectedRepoIds.length) {
    throw new AppError('VALIDATION_ERROR', '关联仓库不能重复');
  }

  const id = createId('req');
  const createdAt = nowIso();
  const [created] = await db.insert(requirements).values({
    id, businessId, key, title, description, owner, priority, createdAt, updatedAt: createdAt,
    status: 'DEVELOPING', hasRollbackAlert: false,
  }).onConflictDoNothing({ target: requirements.key }).returning({ id: requirements.id });
  // defensive-ok: custom keys may conflict with existing or Git-discovered requirements.
  if (!created) throw new AppError('CONFLICT', `需求 ${key} 已存在`, 409);

  if (expectedRepoIds.length) {
    const repos = await db.select({ businessId: repositories.businessId }).from(repositories)
      .where(inArray(repositories.id, expectedRepoIds));
    // defensive-ok: requested repository IDs must exist and belong to the selected business.
    if (repos.length !== expectedRepoIds.length) throw new AppError('NOT_FOUND', '关联仓库不存在', 404);
    // defensive-ok: prevent linking a requirement across business boundaries.
    if (repos.some(repo => repo.businessId !== businessId)) {
      throw new AppError('VALIDATION_ERROR', '关联仓库不属于该业务');
    }
    await db.insert(tracks).values(expectedRepoIds.map(repoId => newTrack(id, repoId, createdAt)));
  }
  return getRequirement(db, id);
}
