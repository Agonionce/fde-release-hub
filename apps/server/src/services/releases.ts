import {
  classifyBranchRole, extractVersionFromBranch, type MergeRequestRecord, type Repository,
  type RollbackReleaseRequest, type RollbackReleaseResult,
} from '@fde/shared';
import { and, desc, eq, inArray, isNotNull, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import type { DB } from '../db/connection';
import {
  mergeRequests, releaseMrs, releases, releaseTracks, repositories, trackMrs, tracks, type Release,
} from '../db/schema';
import { AppError, createId, found, nowIso } from '../lib/http';
import type { Publication, PublicationEvent } from '../strategies/workflows';
import { Changes, repositoryContext } from './changes';
import { getRelease } from './queries';

function newRelease(repo: Repository, input: Publication, at: string): Release {
  return {
    ...input, id: createId('rel'), businessId: repo.businessId, repoId: repo.id, repoName: repo.name,
    status: 'IN_PROGRESS', backMergedToTrunk: repo.workflowMode === 'TRUNK_BASED',
    createdAt: at, publishedAt: null, rolledBackAt: null, rolledBackToVersion: null, rollbackReason: null,
  };
}

function byBranch(db: DB, repoId: string, branch: string) {
  return db.select().from(releases).where(and(
    eq(releases.repoId, repoId), eq(releases.releaseType, 'RELEASE_BRANCH'), eq(releases.branchName, branch)
  )).get();
}

function repoTracks(db: DB, repoId: string) {
  return db.query.tracks.findMany({
    where: and(eq(tracks.repoId, repoId), or(
      and(eq(tracks.status, 'MERGED'), isNull(tracks.publishedReleaseId)),
      isNotNull(tracks.rollbackInfo),
    )),
    with: { latestMr: true },
  });
}

type Candidate = Awaited<ReturnType<typeof repoTracks>>[number];

function pending(track: Candidate) {
  return track.status === 'MERGED' && track.publishedReleaseId === null;
}

async function hotfixMerges(db: DB, repo: Repository) {
  const rows = await db.select().from(mergeRequests).where(and(
    eq(mergeRequests.repoId, repo.id), eq(mergeRequests.state, 'MERGED'),
    eq(mergeRequests.targetBranch, repo.workflowConfig.stableBranch),
    notInArray(mergeRequests.id, deliveredMrs(db)),
  ));
  return rows.filter(mr =>
    classifyBranchRole(mr.sourceBranch, repo.workflowMode, repo.workflowConfig) === 'HOTFIX');
}

function deliveredMrs(db: DB) {
  return db.select({ id: releaseMrs.mrId }).from(releaseMrs)
    .innerJoin(releases, eq(releases.id, releaseMrs.releaseId))
    .where(eq(releases.status, 'PUBLISHED'));
}

async function attach(change: Changes, release: Release, members: Candidate[]) {
  const { db } = change.context;
  change.releaseId = release.id;
  for (const track of members) {
    change.requirementIds.add(track.requirementId);
    const mr = track.latestMr;
    const source = {
      sourceBranch: mr ? mr.sourceBranch : track.activeBranch,
      mergeRequestTitle: mr && mr.title,
    };
    await db.insert(releaseTracks).values({ releaseId: release.id, trackId: track.id, ...source })
      .onConflictDoUpdate({ target: [releaseTracks.releaseId, releaseTracks.trackId], set: source });
  }
  const ids = members.map(t => t.id);
  // A single track may require multiple merges, and one MR can deliver multiple requirements.
  const mrs = await db.selectDistinct({ mrId: trackMrs.mrId }).from(trackMrs)
    .innerJoin(mergeRequests, eq(trackMrs.mrId, mergeRequests.id))
    .where(and(inArray(trackMrs.trackId, ids), eq(mergeRequests.state, 'MERGED'),
      notInArray(trackMrs.mrId, deliveredMrs(db))));
  if (mrs.length) {
    await db.insert(releaseMrs).values(mrs.map(({ mrId }) => ({ releaseId: release.id, mrId })))
      .onConflictDoNothing();
  }
  const update = release.status === 'PUBLISHED'
    ? { status: 'RELEASED' as const, publishedReleaseId: release.id, candidateVersion: null, rollbackInfo: null }
    : { candidateVersion: release.version };
  await db.update(tracks).set({ ...update, updatedAt: change.at })
    .where(inArray(tracks.id, ids));
}

export async function cutRelease(change: Changes, branchName: string, version: string, headSha: string) {
  const { db, repo } = change.context;
  const existing = await byBranch(db, repo.id, branchName);
  if (existing) {
    change.releaseId = existing.id;
    return;
  }
  const release = newRelease(repo, {
    releaseType: 'RELEASE_BRANCH', version, branchName, tagName: null,
    commitSha: headSha, notes: '', mergedToStable: false,
  }, change.at);
  const inserted = await db.insert(releases).values(release)
    .onConflictDoNothing({ target: [releases.repoId, releases.version] }).returning({ id: releases.id });
  // defensive-ok: another branch may already own this version on the same repository
  if (!inserted.length) throw new AppError('CONFLICT', 'Release version already exists', 409);
  await attach(change, release, (await repoTracks(db, repo.id)).filter(pending));
}

export async function addReleaseFix(change: Changes, branch: string) {
  const { db, repo } = change.context;
  const release = await byBranch(db, repo.id, branch);
  if (release && release.status === 'IN_PROGRESS') {
    const members = await repoTracks(db, repo.id);
    await attach(change, release, members.filter(t => pending(t) && change.requirementIds.has(t.requirementId)));
  }
}

function publicationInput(
  change: Changes, event: PublicationEvent | MergeRequestRecord, candidates: Candidate[], patches: MergeRequestRecord[]
): Publication {
  const { repo } = change.context;
  if (!('eventType' in event)) {
    return {
      releaseType: 'RELEASE_BRANCH', branchName: event.sourceBranch, tagName: null,
      version: extractVersionFromBranch(event.sourceBranch, repo.workflowConfig),
      commitSha: event.mergeCommitSha!, notes: event.title, mergedToStable: true,
    };
  }

  const branch = event.eventType === 'tag.pushed' ? event.targetBranch : event.branchName;
  let hotfix = false;
  if (branch === repo.workflowConfig.stableBranch) {
    const version = event.eventType === 'tag.pushed' ? event.tagName : event.version;
    hotfix = patches.some(mr => mr.mergeCommitSha === event.commitSha ||
      extractVersionFromBranch(mr.sourceBranch, repo.workflowConfig).replace(/^v/, '') === version.replace(/^v/, ''));
    if (repo.workflowMode === 'BRANCH_RELEASE' && candidates.some(t => t.rollbackInfo !== null)) hotfix = true;
  }
  return change.workflow.publication(repo, event, hotfix);
}

async function resolvePublication(db: DB, repo: Repository, input: Publication) {
  const matches = await db.select().from(releases).where(and(
    eq(releases.repoId, repo.id),
    or(eq(releases.version, input.version), input.releaseType === 'RELEASE_BRANCH'
      ? and(eq(releases.releaseType, 'RELEASE_BRANCH'), eq(releases.branchName, input.branchName))
      : undefined),
  ));
  const [existing] = matches;
  // Once a stable hotfix has shipped, a replay no longer has pending patch MRs.
  if (matches.length === 1 && existing && existing.releaseType === 'HOTFIX' &&
      existing.status === 'PUBLISHED' && existing.commitSha === input.commitSha) return existing;
  // defensive-ok: a hook must identify one version on one release branch
  if (matches.length > 1 || (existing && (existing.releaseType !== input.releaseType ||
    (input.releaseType === 'RELEASE_BRANCH' && existing.branchName !== input.branchName)))) {
    throw new AppError('CONFLICT', 'Release branch and version belong to different releases', 409);
  }
  if (existing && existing.status === 'ROLLED_BACK') {
    throw new AppError('INVALID_STATE_TRANSITION', 'A rolled-back version cannot be republished', 409);
  }
  return existing;
}

// A tag may arrive after the release MR. Complete its metadata without sending a second publication.
async function completePublication(change: Changes, existing: Release, input: Publication) {
  const { db, repo } = change.context;
  const stable = !existing.mergedToStable && input.mergedToStable;
  const tagged = existing.tagName === null && input.tagName !== null;
  if (!stable && !tagged) return;
  await db.update(releases).set({
    mergedToStable: existing.mergedToStable || input.mergedToStable,
    ...(tagged && { tagName: input.tagName, version: input.version, commitSha: input.commitSha }),
  }).where(eq(releases.id, existing.id));
  if (stable) {
    change.backMergeRequired = true;
    await db.update(repositories).set({ needsBackMerge: true }).where(eq(repositories.id, repo.id));
  }
  if (tagged && repo.latestPublishedVersion === existing.version) {
    await db.update(repositories).set({ latestPublishedVersion: input.version }).where(eq(repositories.id, repo.id));
  }
}

async function snapshotMembers(change: Changes, release: Release, candidates: Candidate[]) {
  const { db } = change.context;
  // An empty cut is also a snapshot. Never widen it to include later develop merges.
  const snapshot = await db.select().from(releaseTracks).where(eq(releaseTracks.releaseId, release.id));
  const ids = new Set(snapshot.map(s => s.trackId));
  await db.delete(releaseTracks).where(eq(releaseTracks.releaseId, release.id));
  await db.delete(releaseMrs).where(eq(releaseMrs.releaseId, release.id));
  await db.update(tracks).set({ candidateVersion: null }).where(and(
    eq(tracks.repoId, release.repoId), eq(tracks.candidateVersion, release.version)
  ));
  return candidates.filter(t => ids.has(t.id) && pending(t));
}

export async function publish(change: Changes, event: PublicationEvent | MergeRequestRecord) {
  const { db, repo } = change.context;
  const candidates = await repoTracks(db, repo.id);
  const patches = await hotfixMerges(db, repo);
  const input = publicationInput(change, event, candidates, patches);
  const existing = await resolvePublication(db, repo, input);
  // defensive-ok: the publication hook may arrive without a prior cut
  const release = existing ?? newRelease(repo, input, change.at);
  change.releaseId = release.id;
  if (existing && existing.status === 'PUBLISHED') {
    await completePublication(change, existing, input);
  } else {
    let members: Candidate[];
    if (input.releaseType === 'HOTFIX') {
      const linked = await db.select().from(trackMrs).where(inArray(trackMrs.mrId, patches.map(m => m.id)));
      const patched = new Set(linked.map(t => t.trackId));
      members = candidates.filter(t => t.rollbackInfo !== null || patched.has(t.id));
    } else {
      members = existing ? await snapshotMembers(change, existing, candidates) : candidates.filter(pending);
    }
    const published: Release = { ...release, ...input, status: 'PUBLISHED', publishedAt: change.at };
    if (existing) await db.update(releases).set(published).where(eq(releases.id, release.id));
    else await db.insert(releases).values(published);
    await attach(change, published, members);
    change.published = true;
    change.backMergeRequired = repo.workflowMode === 'BRANCH_RELEASE' && input.mergedToStable;
    await db.update(repositories).set({
      latestPublishedVersion: input.version,
      needsBackMerge: change.backMergeRequired || repo.needsBackMerge,
    }).where(eq(repositories.id, repo.id));
  }
  if (!('eventType' in event)) {
    await db.insert(releaseMrs).values({ releaseId: release.id, mrId: event.id }).onConflictDoNothing();
  }
}

export async function backMerge(change: Changes, mr: MergeRequestRecord) {
  const { db, repo, notifications } = change.context;
  const synced = await db.update(releases).set({ backMergedToTrunk: true }).where(and(
    eq(releases.repoId, repo.id), eq(releases.status, 'PUBLISHED'), eq(releases.backMergedToTrunk, false),
    mr.sourceBranch === repo.workflowConfig.stableBranch
      ? eq(releases.mergedToStable, true) : eq(releases.branchName, mr.sourceBranch),
  )).returning({ id: releases.id });
  for (const { id } of synced) await db.insert(releaseMrs).values({ releaseId: id, mrId: mr.id });
  await db.update(repositories).set({ needsBackMerge: false, lastBackMergedAt: change.at })
    .where(eq(repositories.id, repo.id));
  await notifications.emit({ triggerEvent: 'BACK_MERGE_COMPLETED', mr, actor: change.actor });
}

export async function rollback(
  db: DB, id: string, input: RollbackReleaseRequest
): Promise<RollbackReleaseResult> {
  const release = await getRelease(db, id);
  if (release.status !== 'PUBLISHED') {
    throw new AppError('INVALID_STATE_TRANSITION', 'Only published releases can be rolled back', 409);
  }
  const context = await repositoryContext(db, release.repoId);
  const change = new Changes(context, input.operator, nowIso());
  // Row order breaks ties between two publications within the same millisecond.
  const older = await db.select({ version: releases.version }).from(releases).where(and(
    // defensive-ok: omission selects the preceding version instead of an explicit target
    input.targetReleaseId === undefined ? undefined : eq(releases.id, input.targetReleaseId),
    eq(releases.repoId, release.repoId), eq(releases.status, 'PUBLISHED'), ne(releases.id, id),
    sql`(${releases.publishedAt}, rowid) < (${release.publishedAt}, (SELECT rowid FROM releases WHERE id = ${id}))`,
  )).orderBy(desc(releases.publishedAt), desc(sql`rowid`)).limit(1).get();
  // defensive-ok: an explicit target must exist and be a previous publication on this repository
  if (input.targetReleaseId !== undefined && !older) {
    found(await db.select({ id: releases.id }).from(releases)
      .where(eq(releases.id, input.targetReleaseId)).get(), 'Target release');
    throw new AppError('INVALID_STATE_TRANSITION', 'Invalid rollback target', 409);
  }
  const version = older ? older.version : null; // defensive-ok: no previous publication on the first rollback
  await db.update(releases).set({
    status: 'ROLLED_BACK', rolledBackAt: change.at, rollbackReason: input.reason, rolledBackToVersion: version,
  }).where(eq(releases.id, id));
  await db.update(repositories).set({ latestPublishedVersion: version }).where(eq(repositories.id, release.repoId));
  const reverted = await db.update(tracks).set({
    status: 'MERGED', publishedReleaseId: null, updatedAt: change.at,
    rollbackInfo: {
      rolledBackFromVersion: release.version, rolledBackToVersion: version, reason: input.reason, occurredAt: change.at,
    },
  }).where(eq(tracks.publishedReleaseId, id)).returning({ requirementId: tracks.requirementId });
  for (const track of reverted) change.requirementIds.add(track.requirementId);
  const { affected } = await change.record('release.rolled_back',
    `${input.operator} 回滚 ${release.version}，${input.reason}`, { ...input, releaseId: id });
  const rolledBackRelease = await getRelease(db, id);
  await context.notifications.emit({
    triggerEvent: 'RELEASE_ROLLED_BACK', release: rolledBackRelease, actor: input.operator,
  });
  return {
    rolledBackRelease, activeTargetVersion: version,
    affectedRequirements: affected, notificationsSent: context.notifications.sent,
  };
}
