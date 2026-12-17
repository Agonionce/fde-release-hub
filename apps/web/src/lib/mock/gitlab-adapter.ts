import type {
  CIStatus,
  GitLabRawWebhook,
  GitWebhookEvent,
  MergeRequestRecord,
  Repository,
} from '@fde/shared';
import { ApiClientError } from '../api-error';

/**
 * Frontend mirror of the backend `GitLabWebhookAdapter`, used only by the
 * `VITE_API_MOCK=true` in-memory engine. Translates the GitLab raw webhook subset
 * (`push`, `tag_push`, `merge_request`, `pipeline`) into normalized `GitWebhookEvent[]`.
 */

const ZERO_SHA = /^0+$/;

function stripRef(ref: string | undefined, prefix: string): string | null {
  if (!ref) return null;
  return ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
}

export function mapGitLabPipelineStatus(status: string | undefined): CIStatus | undefined {
  switch ((status ?? '').toLowerCase()) {
    case 'success':
    case 'passed':
      return 'SUCCESS';
    case 'failed':
    case 'canceled':
    case 'cancelled':
      return 'FAILED';
    case 'running':
      return 'RUNNING';
    case 'pending':
    case 'created':
    case 'waiting_for_resource':
    case 'preparing':
    case 'scheduled':
      return 'PENDING';
    default:
      return undefined;
  }
}

function adapterError(message: string): ApiClientError {
  return new ApiClientError('WEBHOOK_ADAPTER_ERROR', message, 400);
}

export function normalizeGitLabWebhook(
  repo: Repository,
  raw: GitLabRawWebhook,
  findOpenMrBySourceBranch: (repoId: string, branch: string) => MergeRequestRecord | undefined,
  hasMr: (repoId: string, externalMrId: string) => boolean
): GitWebhookEvent[] {
  const actor = raw.user_name?.trim() || 'gitlab-user';
  const cfg = repo.workflowConfig;

  switch (raw.object_kind) {
    case 'push': {
      const branchName = stripRef(raw.ref, 'refs/heads/');
      if (!branchName) throw adapterError('Push Hook 缺少 ref 字段');
      const events: GitWebhookEvent[] = [];
      if (raw.before && ZERO_SHA.test(raw.before)) {
        events.push({
          eventType: 'branch.created',
          repoId: repo.id,
          actor,
          branchName,
          baseBranch: cfg.trunkBranch,
          headSha: (raw.after ?? raw.checkout_sha ?? 'a1b2c3d4').slice(0, 12),
        });
      }
      for (const commit of raw.commits ?? []) {
        events.push({
          eventType: 'commit.pushed',
          repoId: repo.id,
          actor,
          branchName,
          commitSha: commit.id.slice(0, 12) || 'e5f6a7b8',
          commitMessage: commit.message || '(empty message)',
        });
      }
      if (events.length === 0 && raw.message) {
        events.push({
          eventType: 'commit.pushed',
          repoId: repo.id,
          actor,
          branchName,
          commitSha: (raw.after ?? 'e5f6a7b8').slice(0, 12),
          commitMessage: raw.message,
        });
      }
      return events;
    }

    case 'tag_push': {
      const tagName = stripRef(raw.ref, 'refs/tags/');
      if (!tagName) throw adapterError('Tag Push Hook 缺少 ref 字段');
      return [
        {
          eventType: 'tag.pushed',
          repoId: repo.id,
          actor,
          tagName,
          targetBranch:
            repo.workflowMode === 'TRUNK_BASED' ? cfg.trunkBranch : cfg.stableBranch,
          commitSha: (raw.checkout_sha ?? raw.after ?? '77ab12cd').slice(0, 12),
          message: raw.message ?? '',
        },
      ];
    }

    case 'merge_request': {
      const attrs = raw.object_attributes;
      if (!attrs || attrs.iid === undefined) {
        throw adapterError('Merge Request Hook 缺少 object_attributes.iid');
      }
      const externalMrId = String(attrs.iid);
      const labels = (raw.labels ?? []).map((l) => l.title);
      const ciStatus = mapGitLabPipelineStatus(attrs.head_pipeline_status);
      const isDraft = attrs.draft ?? attrs.work_in_progress;
      const action = (attrs.action ?? '').toLowerCase();
      const state = (attrs.state ?? '').toLowerCase();

      if (action === 'merge' || state === 'merged') {
        if (!attrs.source_branch || !attrs.target_branch) {
          throw adapterError('合入事件缺少 source_branch / target_branch');
        }
        return [
          {
            eventType: 'mr.merged',
            repoId: repo.id,
            actor,
            externalMrId,
            title: attrs.title,
            sourceBranch: attrs.source_branch,
            targetBranch: attrs.target_branch,
            mergeCommitSha: (attrs.merge_commit_sha ?? '99c0ffee').slice(0, 12),
          },
        ];
      }

      const isOpen = action === 'open' || action === 'reopen' || !hasMr(repo.id, externalMrId);
      if (isOpen) {
        if (!attrs.source_branch || !attrs.target_branch || !attrs.title) {
          throw adapterError('新建 MR 事件缺少 title / source_branch / target_branch');
        }
        return [
          {
            eventType: 'mr.opened',
            repoId: repo.id,
            actor,
            externalMrId,
            title: attrs.title,
            description: attrs.description ?? '',
            sourceBranch: attrs.source_branch,
            targetBranch: attrs.target_branch,
            isDraft: isDraft ?? false,
            ciStatus: ciStatus ?? 'RUNNING',
            reviewStatus: attrs.approved ? 'APPROVED' : 'PENDING',
            labels,
          },
        ];
      }

      return [
        {
          eventType: 'mr.updated',
          repoId: repo.id,
          actor,
          externalMrId,
          title: attrs.title,
          isDraft,
          ciStatus,
          reviewStatus:
            action === 'approved' || attrs.approved
              ? 'APPROVED'
              : action === 'unapproved'
                ? 'PENDING'
                : undefined,
          labels: raw.labels ? labels : undefined,
        },
      ];
    }

    case 'pipeline': {
      const attrs = raw.object_attributes;
      const branch = stripRef(raw.ref, 'refs/heads/');
      const ciStatus = mapGitLabPipelineStatus(attrs?.status);
      if (!branch || !ciStatus) {
        throw adapterError('Pipeline Hook 需要 ref 与 object_attributes.status');
      }
      const mr = findOpenMrBySourceBranch(repo.id, branch);
      if (!mr) return [];
      return [
        {
          eventType: 'mr.updated',
          repoId: repo.id,
          actor,
          externalMrId: mr.externalMrId,
          ciStatus,
        },
      ];
    }

    default:
      throw adapterError('不支持的 GitLab object_kind');
  }
}
