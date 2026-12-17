import {
  GitLabRawWebhookSchema,
  GitWebhookEventSchema,
  type CIStatus,
  type GitLabRawWebhook,
  type GitWebhookEvent,
  type IGitWebhookAdapter,
  type MergeRequestUpdatedWebhookEvent,
} from '@fde/shared';
import { AppError } from '../lib/http';

export class NormalizedWebhookAdapter implements IGitWebhookAdapter {
  readonly platform = 'GENERIC_GIT';

  normalize(_repoId: string | undefined, rawPayload: unknown): [GitWebhookEvent] {
    return [GitWebhookEventSchema.parse(rawPayload)];
  }
}

function pipelineStatus(status: string): CIStatus {
  switch (status.toLowerCase()) {
    case 'success':
      return 'SUCCESS';
    case 'running':
      return 'RUNNING';
    case 'failed':
    case 'canceled':
      return 'FAILED';
    case 'created':
    case 'pending':
    case 'preparing':
    case 'scheduled':
    case 'manual':
    case 'skipped':
    case 'waiting_for_resource':
      return 'PENDING';
    default:
      throw new AppError('WEBHOOK_ADAPTER_ERROR', `Unknown GitLab pipeline status ${status}`);
  }
}

function pushEvents(repoId: string, hook: GitLabRawWebhook): GitWebhookEvent[] {
  const prefix = hook.object_kind === 'tag_push' ? 'refs/tags/' : 'refs/heads/';
  // defensive-ok: GitLab ref is optional across hook kinds but required for pushes.
  if (!hook.ref?.startsWith(prefix) || hook.ref.length === prefix.length) {
    throw new AppError('WEBHOOK_ADAPTER_ERROR', `Expected a GitLab ref under ${prefix}`);
  }
  // defensive-ok: Optional zero destination SHA means deletion, never a publication.
  if (hook.after && /^0+$/.test(hook.after)) return [];
  const name = hook.ref.slice(prefix.length);
  const base = { repoId, actor: hook.user_name };
  // defensive-ok: GitLab can supply the destination SHA via either field.
  const sha = hook.checkout_sha ?? hook.after;
  if (hook.object_kind === 'tag_push') {
    return [GitWebhookEventSchema.parse({
      ...base,
      eventType: 'tag.pushed',
      tagName: name,
      // defensive-ok: Only hooks with explicit branch metadata override the contract's main branch.
      targetBranch: hook.object_attributes?.target_branch,
      commitSha: sha,
      message: hook.message,
    })];
  }

  const events: GitWebhookEvent[] = [];
  // defensive-ok: Only a zero source SHA identifies a branch cut.
  if (hook.before && /^0+$/.test(hook.before)) {
    events.push(GitWebhookEventSchema.parse({
      ...base, eventType: 'branch.created', branchName: name, headSha: sha,
    }));
  }
  // defensive-ok: A push can include individual commits or a single message.
  if (hook.commits?.length) {
    for (const commit of hook.commits) {
      events.push(GitWebhookEventSchema.parse({
        ...base, eventType: 'commit.pushed', branchName: name,
        commitSha: commit.id, commitMessage: commit.message,
      }));
    }
  } else if (hook.message) { // defensive-ok: A push without a commit list can carry a single message.
    events.push(GitWebhookEventSchema.parse({
      ...base, eventType: 'commit.pushed', branchName: name,
      commitSha: sha, commitMessage: hook.message,
    }));
  }
  return events;
}

export class GitLabWebhookAdapter implements IGitWebhookAdapter {
  readonly platform = 'GITLAB';

  normalize(repoId: string, rawPayload: unknown): GitWebhookEvent[] {
    const hook = GitLabRawWebhookSchema.parse(rawPayload);
    if (hook.object_kind === 'push' || hook.object_kind === 'tag_push') {
      return pushEvents(repoId, hook);
    }

    const attrs = hook.object_attributes;
    // defensive-ok: The shared GitLab subset uses iid to correlate both MR and pipeline hooks.
    if (attrs?.iid === undefined) {
      throw new AppError('WEBHOOK_ADAPTER_ERROR', 'GitLab MR and pipeline hooks require object_attributes.iid');
    }
    const base = { repoId, actor: hook.user_name, externalMrId: String(attrs.iid) };
    if (hook.object_kind === 'pipeline') {
      // defensive-ok: Only pipeline hooks require a status.
      if (!attrs.status) throw new AppError('WEBHOOK_ADAPTER_ERROR', 'GitLab pipeline status is required');
      return [GitWebhookEventSchema.parse({
        ...base, eventType: 'mr.updated', ciStatus: pipelineStatus(attrs.status),
      })];
    }

    // defensive-ok: GitLab action distinguishes updates to MRs that are still in opened state.
    const action = attrs.action ?? attrs.state;
    const branches = { sourceBranch: attrs.source_branch, targetBranch: attrs.target_branch };
    if (action === 'merge' || action === 'merged') {
      return [GitWebhookEventSchema.parse({
        ...base, ...branches, eventType: 'mr.merged',
        title: attrs.title, mergeCommitSha: attrs.merge_commit_sha,
      })];
    }

    // Sparse updates must leave earlier approvals, CI, labels and draft state intact.
    const changes: Partial<MergeRequestUpdatedWebhookEvent> = {};
    // defensive-ok: GitLab exposes draft state through either optional flag.
    const draft = attrs.draft ?? attrs.work_in_progress;
    // defensive-ok: Only map fields present on this external MR hook.
    if (draft !== undefined) changes.isDraft = draft;
    // defensive-ok: An omitted title preserves the existing title.
    if (attrs.title !== undefined) changes.title = attrs.title;
    // defensive-ok: Omitted labels differ from an explicit empty label list.
    if (hook.labels) changes.labels = hook.labels.map(label => label.title);
    // defensive-ok: MR edits can omit CI status.
    if (attrs.head_pipeline_status !== undefined) changes.ciStatus = pipelineStatus(attrs.head_pipeline_status);
    if (attrs.detailed_merge_status === 'requested_changes') {
      changes.reviewStatus = 'CHANGES_REQUESTED';
    } else if (attrs.approved || action === 'approved') {
      changes.reviewStatus = 'APPROVED';
    } else if (attrs.approved === false || action === 'unapproved') {
      changes.reviewStatus = 'PENDING';
    }

    switch (action) {
      case 'open':
      case 'opened':
      case 'reopen':
        return [GitWebhookEventSchema.parse({
          ...base, ...branches, ...changes, eventType: 'mr.opened', description: attrs.description,
        })];
      case 'update':
      case 'approved':
      case 'unapproved':
      case 'approval':
      case 'unapproval':
        return [GitWebhookEventSchema.parse({ ...base, ...changes, eventType: 'mr.updated' })];
      default:
        throw new AppError('WEBHOOK_ADAPTER_ERROR', `Unsupported GitLab merge request action ${action}`);
    }
  }
}
