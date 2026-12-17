import { aggregateRequirementStatus } from '@fde/shared';
import { eq, inArray } from 'drizzle-orm';
import { FeishuAuditDryRunSender, Notifications } from '../adapters/feishu';
import type { DB } from '../db/connection';
import { events, requirements } from '../db/schema';
import { createId } from '../lib/http';
import { workflows } from '../strategies/workflows';
import { requireBusiness, getRepo, requirementSummaries } from './queries';

export async function repositoryContext(db: DB, repoId: string) {
  const repo = await getRepo(db, repoId);
  const business = await requireBusiness(db, repo.businessId);
  const notifications = new Notifications(new FeishuAuditDryRunSender(db), business, repo);
  return { db, repo, business, notifications };
}

type RepositoryContext = Awaited<ReturnType<typeof repositoryContext>>;

/** Collect track mutations from one event, then roll up each touched requirement exactly once. */
export class Changes {
  readonly requirementIds = new Set<string>();
  releaseId: string | null = null;
  published = false;
  backMergeRequired = false;

  constructor(readonly context: RepositoryContext, readonly actor: string, readonly at: string) {}

  get workflow() { return workflows[this.context.repo.workflowMode]; }

  async record(eventType: string, summary: string, payload: Record<string, unknown>) {
    const { db, repo, notifications } = this.context;
    const affected = await requirementSummaries(db, inArray(requirements.id, [...this.requirementIds]));
    // The timeline represents one event. Multi-key operations have no single before/after pair.
    const before = affected.length === 1 ? affected[0]!.status : null;
    for (const requirement of affected) {
      const previous = requirement.status;
      const changes = { ...aggregateRequirementStatus(requirement.tracks), updatedAt: this.at };
      await db.update(requirements).set(changes).where(eq(requirements.id, requirement.id));
      Object.assign(requirement, changes);
      if (previous !== requirement.status) {
        await notifications.emit({
          triggerEvent: 'REQUIREMENT_STATUS_CHANGED', requirement, before: previous, actor: this.actor,
        });
      }
    }

    const id = createId('evt');
    await db.insert(events).values({
      id, businessId: repo.businessId, repoId: repo.id, repoName: repo.name,
      actor: this.actor, eventType, summary, payload, createdAt: this.at,
      requirementKeys: affected.map(r => r.key), statusBefore: before,
      statusAfter: affected.length === 1 ? affected[0]!.status : null,
    });
    return { id, affected };
  }
}
