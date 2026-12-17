import { and, desc, eq, getTableColumns, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import type {
  BusinessDetail, BusinessSummary, GitEventTimelineItem, IMNotificationRecord, ListReleasesQuery,
  ListRequirementsQuery, PublishedVersionAttribution, ReleaseDetail, ReleaseSummary, Repository,
  RequirementDetail, RequirementSummary,
} from '@fde/shared';
import type { DB } from '../db/connection';
import {
  branches, businesses, events, mergeRequests, notifications, releaseMrs, releases, releaseTracks,
  repositories, requirements, trackBranches, trackMrs, tracks, type Business, type Release,
} from '../db/schema';
import { found } from '../lib/http';

function businessSummaries(db: DB) {
  const forBusiness = eq(requirements.businessId, businesses.id);
  return db.select({
    ...getTableColumns(businesses),
    repoCount: db.$count(repositories, eq(repositories.businessId, businesses.id)),
    requirementCount: db.$count(requirements, forBusiness),
    releasedRequirementCount: db.$count(requirements, and(forBusiness, eq(requirements.status, 'RELEASED'))),
    rollbackAlertCount: db.$count(requirements, and(forBusiness, eq(requirements.hasRollbackAlert, true))),
  }).from(businesses);
}

export async function requireBusiness(db: DB, id: string): Promise<Business> {
  return found(await db.select().from(businesses).where(eq(businesses.id, id)).get(), 'Business');
}

export async function listBusinesses(db: DB): Promise<BusinessSummary[]> {
  return businessSummaries(db).orderBy(businesses.createdAt, sql`rowid`);
}

export async function getBusiness(db: DB, id: string): Promise<BusinessDetail> {
  const summary = found(await businessSummaries(db).where(eq(businesses.id, id)).get(), 'Business');
  const repos = await db.select().from(repositories).where(eq(repositories.businessId, id))
    .orderBy(repositories.createdAt, sql`rowid`);
  return { ...summary, repositories: repos };
}

export async function getRepo(db: DB, id: string): Promise<Repository> {
  return found(await db.select().from(repositories).where(eq(repositories.id, id)).get(), 'Repository');
}

type Publication = Pick<Release, 'id' | 'repoId' | 'repoName' | 'version' | 'releaseType' | 'status' | 'publishedAt'>;

// Both active attributions and history refer to versions that reached publication.
function attribution(release: Publication): PublishedVersionAttribution {
  return {
    repoId: release.repoId, repoName: release.repoName, releaseId: release.id, version: release.version,
    releaseType: release.releaseType, releaseStatus: release.status, releasedAt: release.publishedAt!,
  };
}

export async function requirementSummaries(db: DB, where: SQL): Promise<RequirementSummary[]> {
  const rows = await db.query.requirements.findMany({
    where,
    orderBy: [desc(requirements.updatedAt), desc(sql`rowid`)],
    with: {
      tracks: {
        columns: { latestMrId: false },
        with: {
          latestMr: true,
          publication: {
            columns: {
              id: true, repoId: true, repoName: true, version: true, releaseType: true, status: true, publishedAt: true,
            },
          },
          repo: { columns: { name: true, workflowMode: true } },
        },
      },
    },
  });
  return rows.map(({ tracks, ...requirement }) => {
    const publishedVersions: PublishedVersionAttribution[] = [];
    const summaries = tracks.map(({ repo, publication, ...track }) => {
      const summary = { ...track, repoName: repo.name, workflowMode: repo.workflowMode };
      // defensive-ok: the publication relation is null before release and after rollback
      if (!publication) return { ...summary, publishedVersion: null, publishedAt: null };
      publishedVersions.push(attribution(publication));
      return { ...summary, publishedVersion: publication.version, publishedAt: publication.publishedAt };
    });
    return { ...requirement, tracks: summaries, publishedVersions };
  });
}

export async function listRequirements(
  db: DB, businessId: string, { repoId, status, onlyAlerts, search }: ListRequirementsQuery
): Promise<RequirementSummary[]> {
  await requireBusiness(db, businessId);
  const terms = [eq(requirements.businessId, businessId)];
  if (status) terms.push(eq(requirements.status, status));
  if (onlyAlerts) terms.push(eq(requirements.hasRollbackAlert, true));
  if (repoId) {
    // Filter parents only. All sibling tracks contribute to the overall status.
    terms.push(inArray(requirements.id, db.select({ id: tracks.requirementId }).from(tracks)
      .where(eq(tracks.repoId, repoId))));
  }
  if (search) {
    const fields = [requirements.key, requirements.title, requirements.owner, requirements.description];
    terms.push(or(...fields.map(field => sql`instr(lower(${field}), lower(${search.trim()})) > 0`))!);
  }
  return requirementSummaries(db, and(...terms)!);
}

function timeline(db: DB, where: SQL) {
  return db.select().from(events).where(where).orderBy(desc(events.createdAt), desc(sql`rowid`));
}

export async function getRequirement(db: DB, id: string): Promise<RequirementDetail> {
  const [row] = await requirementSummaries(db, eq(requirements.id, id));
  const summary = found(row, 'Requirement');
  const ids = summary.tracks.map(track => track.id);
  const branchRows = await db.select(getTableColumns(branches)).from(trackBranches)
    .innerJoin(branches, eq(trackBranches.branchId, branches.id))
    .where(inArray(trackBranches.trackId, ids)).orderBy(desc(branches.createdAt));
  const mrs = await db.select(getTableColumns(mergeRequests)).from(trackMrs)
    .innerJoin(mergeRequests, eq(trackMrs.mrId, mergeRequests.id))
    .where(inArray(trackMrs.trackId, ids)).orderBy(desc(mergeRequests.updatedAt));
  const history = await db.select(getTableColumns(releases)).from(releaseTracks)
    .innerJoin(releases, eq(releaseTracks.releaseId, releases.id))
    .where(and(inArray(releaseTracks.trackId, ids), ne(releases.status, 'IN_PROGRESS')))
    .orderBy(desc(releases.publishedAt));
  const items = await timeline(db, and(
    eq(events.businessId, summary.businessId),
    sql`exists (select 1 from json_each(${events.requirementKeys}) where value = ${summary.key})`,
  )!);
  return {
    ...summary, branches: branchRows, mergeRequests: mrs, releaseHistory: history.map(attribution), timeline: items,
  };
}

async function releaseSummaries(db: DB, where: SQL): Promise<ReleaseSummary[]> {
  const rows = await db.query.releases.findMany({
    where,
    orderBy: [desc(sql`coalesce(${releases.publishedAt}, ${releases.createdAt})`), desc(sql`rowid`)],
    with: {
      items: {
        columns: { mergeRequestTitle: true, sourceBranch: true },
        with: {
          track: {
            columns: { status: true },
            with: {
              requirement: { columns: { id: true, key: true, title: true, owner: true, priority: true, status: true } },
            },
          },
        },
      },
    },
  });
  return rows.map(({ items, ...release }) => ({
    ...release,
    requirements: items.map(({ track, ...source }) => {
      const { id, status, ...requirement } = track.requirement;
      return { ...requirement, ...source, requirementId: id, overallStatus: status, repoTrackStatus: track.status };
    }),
  }));
}

export async function listReleases(
  db: DB, businessId: string, { repoId, status }: ListReleasesQuery
): Promise<ReleaseSummary[]> {
  await requireBusiness(db, businessId);
  const terms = [eq(releases.businessId, businessId)];
  if (repoId) terms.push(eq(releases.repoId, repoId));
  if (status) terms.push(eq(releases.status, status));
  return releaseSummaries(db, and(...terms)!);
}

export async function getRelease(db: DB, id: string): Promise<ReleaseDetail> {
  const [row] = await releaseSummaries(db, eq(releases.id, id));
  const summary = found(row, 'Release');
  const mrs = await db.select(getTableColumns(mergeRequests)).from(releaseMrs)
    .innerJoin(mergeRequests, eq(releaseMrs.mrId, mergeRequests.id))
    .where(eq(releaseMrs.releaseId, id)).orderBy(desc(mergeRequests.updatedAt));
  return { ...summary, mergeRequests: mrs };
}

export async function listEvents(db: DB, businessId: string): Promise<GitEventTimelineItem[]> {
  await requireBusiness(db, businessId);
  return timeline(db, eq(events.businessId, businessId));
}

export async function listNotifications(db: DB, businessId: string): Promise<IMNotificationRecord[]> {
  await requireBusiness(db, businessId);
  const rows = await db.select().from(notifications).where(eq(notifications.businessId, businessId))
    .orderBy(desc(notifications.sentAt), desc(sql`rowid`));
  // defensive-ok: optional webhook URLs are stored as SQL NULL and omitted in the API
  return rows.map(({ webhookUrl, ...record }) => webhookUrl === null ? record : { ...record, webhookUrl });
}
