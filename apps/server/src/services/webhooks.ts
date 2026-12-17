import {
  aggregateRequirementStatus, classifyBranchRole, computeSingleMrStatus, extractRequirementKeys,
  type BranchCreatedWebhookEvent, type CommitPushedWebhookEvent, type GitWebhookEvent,
  type MergeRequestMergedWebhookEvent, type MergeRequestOpenedWebhookEvent, type MergeRequestRecord,
  type MergeRequestUpdatedWebhookEvent, type RequirementSummary, type WebhookIngestResult,
} from '@fde/shared';
import { and, eq, getTableColumns } from 'drizzle-orm';
import type { DB } from '../db/connection';
import {
  branches, mergeRequests, repositories, requirements, trackBranches, trackMrs, tracks,
} from '../db/schema';
import { AppError, createId, found, nowIso } from '../lib/http';
import { Changes, repositoryContext } from './changes';
import { newTrack } from './onboarding';
import { getRelease } from './queries';
import { addReleaseFix, backMerge, cutRelease, publish } from './releases';

type BranchEvent = BranchCreatedWebhookEvent | CommitPushedWebhookEvent;
type MrEvent = MergeRequestOpenedWebhookEvent | MergeRequestUpdatedWebhookEvent | MergeRequestMergedWebhookEvent;

async function ensureTrack(change: Changes, key: string) {
  const { db, repo } = change.context;
  const requirement = await db.select({ id: requirements.id }).from(requirements).where(eq(requirements.key, key)).get();
  // defensive-ok: first sighting of an unmanaged key creates its requirement from Git metadata
  const requirementId = requirement ? requirement.id : createId('req');
  if (!requirement) {
    await db.insert(requirements).values({
      id: requirementId, key, title: key, description: '由 Git 事件自动关联', owner: change.actor,
      businessId: repo.businessId, priority: 'P1', status: 'DEVELOPING', hasRollbackAlert: false,
      createdAt: change.at, updatedAt: change.at,
    });
  }
  change.requirementIds.add(requirementId);
  const existing = await db.select().from(tracks).where(and(
    eq(tracks.requirementId, requirementId), eq(tracks.repoId, repo.id),
  )).get();
  // defensive-ok: Git can introduce an unplanned repository for an existing requirement
  if (existing) return existing;
  const track = newTrack(requirementId, repo.id, change.at);
  await db.insert(tracks).values(track);
  return track;
}

async function applyBranch(change: Changes, event: BranchEvent) {
  const { db, repo, business } = change.context;
  const name = event.branchName;
  const role = classifyBranchRole(name, repo.workflowMode, repo.workflowConfig);
  const created = event.eventType === 'branch.created';
  const headSha = created ? event.headSha : event.commitSha;
  const [branch] = await db.insert(branches).values({
    id: createId('br'), repoId: repo.id, repoName: repo.name, name, headSha,
    // defensive-ok: commit events do not supply a base branch
    baseBranch: created ? event.baseBranch : repo.workflowConfig.trunkBranch,
    author: event.actor, createdAt: change.at,
  }).onConflictDoUpdate({ target: [branches.repoId, branches.name], set: { headSha } }).returning();

  const version = change.workflow.cutVersion(repo, name);
  if (created && version !== null) {
    await cutRelease(change, name, version, headSha);
  } else {
    const keys = extractRequirementKeys(created ? [name] : [name, event.commitMessage], business.key);
    for (const key of keys) {
      const track = await ensureTrack(change, key);
      await db.insert(trackBranches).values({ branchId: branch!.id, trackId: track.id }).onConflictDoNothing();
      if ((role === 'FEATURE' || role === 'HOTFIX') && track.status === 'DEVELOPING') {
        await db.update(tracks).set({ activeBranch: name, updatedAt: change.at }).where(eq(tracks.id, track.id));
      }
    }
  }
  return created ? `${event.actor} 创建分支 ${name}` : `${event.actor} 推送至 ${name} · ${event.commitMessage}`;
}

async function saveMr(change: Changes, event: MrEvent, existing: MergeRequestRecord | undefined) {
  const { db, repo } = change.context;
  if (event.eventType === 'mr.updated') {
    const mr = found(existing, 'Merge request');
    const { title, ciStatus, reviewStatus, isDraft, labels } = event;
    const [updated] = await db.update(mergeRequests).set({
      title, ciStatus, reviewStatus, isDraft, labels, updatedAt: change.at,
    }).where(eq(mergeRequests.id, mr.id)).returning();
    return updated!;
  }

  const { externalMrId, sourceBranch, targetBranch } = event;
  const merged = event.eventType === 'mr.merged';
  const checks: Pick<MergeRequestRecord, 'ciStatus' | 'reviewStatus' | 'labels'> =
    // defensive-ok: a standalone merge can arrive without any previous review or CI event
    merged ? existing ?? { ciStatus: 'PENDING', reviewStatus: 'PENDING', labels: [] } : event;
  const mr: MergeRequestRecord = {
    id: existing ? existing.id : createId('mr'), repoId: repo.id, repoName: repo.name,
    externalMrId, sourceBranch, targetBranch, updatedAt: change.at,
    isBackMerge: change.workflow.mergeKind(repo, sourceBranch, targetBranch) === 'BACK_MERGE',
    state: merged ? 'MERGED' : 'OPEN', mergeCommitSha: merged ? event.mergeCommitSha : null,
    mergedAt: merged ? change.at : null, author: existing ? existing.author : event.actor,
    // defensive-ok: standalone merge hooks may omit their title
    title: event.title ?? (existing ? existing.title : sourceBranch),
    isDraft: !merged && event.isDraft,
    ciStatus: checks.ciStatus, reviewStatus: checks.reviewStatus, labels: checks.labels,
  };
  await db.insert(mergeRequests).values(mr).onConflictDoUpdate({ target: mergeRequests.id, set: mr });
  return mr;
}

async function applyMr(change: Changes, event: MrEvent) {
  const { db, repo, business } = change.context;
  const existing = await db.select().from(mergeRequests).where(and(
    eq(mergeRequests.repoId, repo.id), eq(mergeRequests.externalMrId, event.externalMrId)
  )).get();
  if (existing && existing.state === 'MERGED') {
    if (event.eventType === 'mr.merged') return `MR !${existing.externalMrId} 已合入`;
    throw new AppError('INVALID_STATE_TRANSITION', 'Cannot edit a merged request', 409);
  }
  const mr = await saveMr(change, event, existing);
  const kind = change.workflow.mergeKind(repo, mr.sourceBranch, mr.targetBranch);
  const merged = mr.state === 'MERGED';
  const action = { 'mr.opened': '发起', 'mr.updated': '更新', 'mr.merged': '合入' }[event.eventType];
  const summary = `${event.actor} ${action} MR !${mr.externalMrId} · ${mr.sourceBranch} → ${mr.targetBranch}`;
  // Synchronization MRs belong to the release only, regardless of historical keys in their titles.
  if (kind === 'BACK_MERGE' || kind === 'RELEASE_TO_STABLE') {
    if (merged && mr.isBackMerge) await backMerge(change, mr);
    else if (merged) await publish(change, mr);
    return summary;
  }
  if (merged && kind === 'HOTFIX' && repo.workflowMode === 'BRANCH_RELEASE') {
    await db.update(repositories).set({ needsBackMerge: true }).where(eq(repositories.id, repo.id));
  }

  const texts = [mr.sourceBranch, mr.title];
  if (event.eventType === 'mr.opened') texts.push(event.description);
  const keys = new Set(extractRequirementKeys(texts, business.key));
  // Persist links for sparse updates and for branches whose only key was in a commit message.
  const linked = await db.select({ key: requirements.key }).from(tracks)
    .innerJoin(requirements, eq(tracks.requirementId, requirements.id))
    .innerJoin(trackMrs, eq(trackMrs.trackId, tracks.id)).where(eq(trackMrs.mrId, mr.id));
  for (const row of linked) keys.add(row.key);
  const onBranch = await db.select({ key: requirements.key }).from(branches)
    .innerJoin(trackBranches, eq(trackBranches.branchId, branches.id))
    .innerJoin(tracks, eq(tracks.id, trackBranches.trackId))
    .innerJoin(requirements, eq(tracks.requirementId, requirements.id))
    .where(and(eq(branches.repoId, repo.id), eq(branches.name, mr.sourceBranch)));
  for (const row of onBranch) keys.add(row.key);

  for (const key of keys) {
    const track = await ensureTrack(change, key);
    await db.insert(trackMrs).values({ trackId: track.id, mrId: mr.id }).onConflictDoNothing();
    if (merged && track.status === 'RELEASED') continue;
    if (merged && kind === 'OTHER' && track.status === 'MERGED') continue;
    const open = await db.select(getTableColumns(mergeRequests)).from(trackMrs)
      .innerJoin(mergeRequests, eq(mergeRequests.id, trackMrs.mrId))
      .where(and(eq(trackMrs.trackId, track.id), eq(mergeRequests.state, 'OPEN')));
    const status = open.length
      ? aggregateRequirementStatus(open.map(item => ({ status: computeSingleMrStatus(item) }))).status
      : kind === 'OTHER' ? 'DEVELOPING' : computeSingleMrStatus(mr);
    await db.update(tracks).set({
      latestMrId: mr.id, activeBranch: mr.sourceBranch, updatedAt: change.at, status, publishedReleaseId: null,
    }).where(eq(tracks.id, track.id));
  }
  if (merged && change.workflow.cutVersion(repo, mr.targetBranch) !== null) {
    await addReleaseFix(change, mr.targetBranch);
  }
  return summary;
}

async function apply(change: Changes, event: GitWebhookEvent) {
  switch (event.eventType) {
    case 'branch.created':
    case 'commit.pushed':
      return applyBranch(change, event);
    case 'mr.opened':
    case 'mr.updated':
    case 'mr.merged':
      return applyMr(change, event);
    case 'tag.pushed':
    case 'release.published':
      await publish(change, event);
      return `${event.actor} 发布 ${event.eventType === 'tag.pushed' ? event.tagName : event.version}`;
  }
}

export async function ingest(db: DB, repoId: string, batch: GitWebhookEvent[]): Promise<WebhookIngestResult> {
  const context = await repositoryContext(db, repoId);
  const { notifications } = context;
  const eventIds: string[] = [];
  const summaries: string[] = [];
  const requirements = new Map<string, RequirementSummary>();
  let affectedRelease: WebhookIngestResult['affectedRelease'] = null;
  for (const event of batch) {
    // defensive-ok: use receipt time for hooks that omit the source timestamp
    const change = new Changes(context, event.actor, event.occurredAt ?? nowIso());
    const summary = await apply(change, event);
    const { id, affected } = await change.record(event.eventType, summary, event);
    eventIds.push(id);
    summaries.push(summary);
    for (const item of affected) requirements.set(item.id, item);
    if (change.releaseId !== null) {
      const { mergeRequests: _, ...release } = await getRelease(db, change.releaseId);
      affectedRelease = release;
      if (change.published) {
        const triggerEvent = release.releaseType === 'HOTFIX' ? 'HOTFIX_PUBLISHED' : 'RELEASE_PUBLISHED';
        await notifications.emit({ triggerEvent, release, actor: event.actor });
      }
      if (change.backMergeRequired) {
        await notifications.emit({ triggerEvent: 'BACK_MERGE_REQUIRED', release, actor: event.actor });
      }
    }
  }
  return {
    eventIds, processedCount: batch.length, summary: summaries.join('\n'),
    affectedRequirements: [...requirements.values()], affectedRelease, notificationsSent: notifications.sent,
  };
}
