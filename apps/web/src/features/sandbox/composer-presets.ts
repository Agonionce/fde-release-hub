import type {
  CIStatus,
  GitLabRawWebhook,
  GitWebhookEvent,
  Repository,
  RequirementSummary,
  ReviewStatus,
} from '@fde/shared';
import { bumpVersion, suggestTrunkTag } from '../../lib/utils';

/**
 * Smart pre-fill for the Webhook Composer. Pure functions of the active business's live
 * repositories & requirements — the composer never ships canned payloads.
 */

export const COMPOSER_EVENT_TYPES = [
  'branch.created',
  'commit.pushed',
  'mr.opened',
  'mr.updated',
  'mr.merged',
  'tag.pushed',
  'release.published',
] as const satisfies readonly GitWebhookEvent['eventType'][];

export type ComposerEventType = (typeof COMPOSER_EVENT_TYPES)[number];

/** Flat, string-typed form state; converted to a typed event by `draftToEvent`. */
export type ComposerDraft = Record<string, string>;

function randomSha(): string {
  return Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

function nextMrId(requirements: readonly RequirementSummary[]): string {
  const ids = requirements.flatMap((r) => r.tracks.map((t) => Number(t.latestMr?.externalMrId))).filter((n) => Number.isFinite(n));
  return String((ids.length ? Math.max(...ids) : 100) + 1);
}

function slugFromTitle(title: string | undefined): string {
  const ascii = (title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return ascii.slice(0, 24) || 'feature';
}

export function nextVersionFor(repo: Repository, sequenceHint = 1): string {
  if (repo.workflowMode === 'TRUNK_BASED') {
    const today = suggestTrunkTag(1);
    const prefix = today.slice(0, today.lastIndexOf('.') + 1);
    const latest = repo.latestPublishedVersion;
    if (latest?.startsWith(prefix)) {
      const n = Number(latest.slice(prefix.length));
      return `${prefix}${Number.isFinite(n) ? n + 1 : sequenceHint}`;
    }
    return suggestTrunkTag(sequenceHint);
  }
  return bumpVersion(repo.latestPublishedVersion, 'minor');
}

export function buildComposerDefaults(
  type: ComposerEventType,
  repo: Repository,
  requirement: RequirementSummary | undefined,
  allRequirements: readonly RequirementSummary[],
  businessKey: string
): ComposerDraft {
  const cfg = repo.workflowConfig;
  const key = requirement?.key ?? `${businessKey}-${100 + allRequirements.length + 1}`;
  const track = requirement?.tracks.find((t) => t.repoId === repo.id);
  const mr = track?.latestMr ?? null;
  const featureBranch = track?.activeBranch ?? `feat/${key}-${slugFromTitle(requirement?.title)}`;
  const title = `feat(${key}): ${requirement?.title ?? 'new capability'}`;

  switch (type) {
    case 'branch.created':
      return { branchName: featureBranch, baseBranch: cfg.trunkBranch, headSha: randomSha() };
    case 'commit.pushed':
      return { branchName: featureBranch, commitSha: randomSha(), commitMessage: `${title}\n\nRefs ${key}` };
    case 'mr.opened':
      return {
        externalMrId: mr && mr.state === 'OPEN' ? mr.externalMrId : nextMrId(allRequirements),
        title,
        description: `Implements ${key}`,
        sourceBranch: featureBranch,
        targetBranch: cfg.trunkBranch,
        isDraft: 'false',
        ciStatus: 'RUNNING',
        reviewStatus: 'PENDING',
        labels: '',
      };
    case 'mr.updated':
      return {
        externalMrId: mr?.externalMrId ?? nextMrId(allRequirements),
        ciStatus: 'SUCCESS',
        reviewStatus: 'APPROVED',
        isDraft: '',
        labels: 'approved',
      };
    case 'mr.merged':
      return {
        externalMrId: mr?.externalMrId ?? nextMrId(allRequirements),
        title: mr?.title ?? title,
        sourceBranch: mr?.sourceBranch ?? featureBranch,
        targetBranch: mr?.targetBranch ?? cfg.trunkBranch,
        mergeCommitSha: randomSha(),
      };
    case 'tag.pushed': {
      const version = nextVersionFor(repo);
      return {
        tagName: version,
        targetBranch: repo.workflowMode === 'TRUNK_BASED' ? cfg.trunkBranch : cfg.stableBranch,
        commitSha: randomSha(),
        message: `Release ${version}`,
      };
    }
    case 'release.published': {
      const version = nextVersionFor(repo);
      return repo.workflowMode === 'TRUNK_BASED'
        ? { version, branchName: cfg.trunkBranch, tagName: version, commitSha: randomSha(), notes: `${repo.name} ${version}` }
        : {
            version,
            branchName: `${cfg.releaseBranchPrefix}${version.replace(/^v/, '')}`,
            tagName: version,
            commitSha: randomSha(),
            notes: `${repo.name} ${version} release`,
          };
    }
  }
}

function optional(value: string | undefined): string | undefined {
  return value && value.trim() ? value.trim() : undefined;
}

function labels(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Convert the flat draft to a (not yet validated) normalized webhook event. */
export function draftToEvent(type: ComposerEventType, repoId: string, actor: string, d: ComposerDraft): unknown {
  const base = { repoId, actor: actor.trim() || 'developer' };
  switch (type) {
    case 'branch.created':
      return { ...base, eventType: type, branchName: d.branchName?.trim(), baseBranch: d.baseBranch?.trim(), headSha: d.headSha?.trim() };
    case 'commit.pushed':
      return { ...base, eventType: type, branchName: d.branchName?.trim(), commitSha: d.commitSha?.trim(), commitMessage: d.commitMessage };
    case 'mr.opened':
      return {
        ...base,
        eventType: type,
        externalMrId: d.externalMrId?.trim(),
        title: d.title?.trim(),
        description: d.description ?? '',
        sourceBranch: d.sourceBranch?.trim(),
        targetBranch: d.targetBranch?.trim(),
        isDraft: d.isDraft === 'true',
        ciStatus: d.ciStatus as CIStatus,
        reviewStatus: d.reviewStatus as ReviewStatus,
        labels: labels(d.labels),
      };
    case 'mr.updated':
      return {
        ...base,
        eventType: type,
        externalMrId: d.externalMrId?.trim(),
        title: optional(d.title),
        isDraft: d.isDraft === '' || d.isDraft === undefined ? undefined : d.isDraft === 'true',
        ciStatus: optional(d.ciStatus) as CIStatus | undefined,
        reviewStatus: optional(d.reviewStatus) as ReviewStatus | undefined,
        labels: optional(d.labels) ? labels(d.labels) : undefined,
      };
    case 'mr.merged':
      return {
        ...base,
        eventType: type,
        externalMrId: d.externalMrId?.trim(),
        title: optional(d.title),
        sourceBranch: d.sourceBranch?.trim(),
        targetBranch: d.targetBranch?.trim(),
        mergeCommitSha: d.mergeCommitSha?.trim(),
      };
    case 'tag.pushed':
      return { ...base, eventType: type, tagName: d.tagName?.trim(), targetBranch: d.targetBranch?.trim(), commitSha: d.commitSha?.trim(), message: d.message ?? '' };
    case 'release.published':
      return {
        ...base,
        eventType: type,
        version: d.version?.trim(),
        branchName: d.branchName?.trim(),
        tagName: optional(d.tagName),
        commitSha: d.commitSha?.trim(),
        notes: d.notes ?? '',
      };
  }
}

export type GitLabTemplate = 'mr_open' | 'mr_approve' | 'mr_merge' | 'push' | 'tag_push' | 'pipeline';

export const GITLAB_TEMPLATE_LABEL: Record<GitLabTemplate, string> = {
  mr_open: 'MR Hook · open',
  mr_approve: 'MR Hook · approved',
  mr_merge: 'MR Hook · merge',
  push: 'Push Hook',
  tag_push: 'Tag Push Hook',
  pipeline: 'Pipeline Hook',
};

export function buildGitLabTemplate(
  template: GitLabTemplate,
  repo: Repository,
  requirement: RequirementSummary | undefined,
  allRequirements: readonly RequirementSummary[],
  businessKey: string
): GitLabRawWebhook {
  const defaults = buildComposerDefaults('mr.opened', repo, requirement, allRequirements, businessKey);
  const track = requirement?.tracks.find((t) => t.repoId === repo.id);
  const mr = track?.latestMr ?? null;
  const iid = Number(mr?.externalMrId ?? defaults.externalMrId);
  const user = 'gitlab-dev';
  switch (template) {
    case 'mr_open':
      return {
        object_kind: 'merge_request',
        user_name: user,
        object_attributes: {
          iid,
          action: 'open',
          title: defaults.title,
          description: defaults.description,
          source_branch: defaults.sourceBranch,
          target_branch: defaults.targetBranch,
          state: 'opened',
          draft: false,
          head_pipeline_status: 'running',
        },
        labels: [],
      };
    case 'mr_approve':
      return {
        object_kind: 'merge_request',
        user_name: 'tech-lead',
        object_attributes: { iid, action: 'approved', approved: true, head_pipeline_status: 'success', state: 'opened' },
        labels: [{ title: 'approved' }],
      };
    case 'mr_merge':
      return {
        object_kind: 'merge_request',
        user_name: user,
        object_attributes: {
          iid,
          action: 'merge',
          state: 'merged',
          title: mr?.title ?? defaults.title,
          source_branch: mr?.sourceBranch ?? defaults.sourceBranch,
          target_branch: mr?.targetBranch ?? defaults.targetBranch,
          merge_commit_sha: randomSha(),
        },
      };
    case 'push':
      return {
        object_kind: 'push',
        user_name: user,
        ref: `refs/heads/${defaults.sourceBranch}`,
        before: '0000000000000000000000000000000000000000',
        after: randomSha(),
        commits: [{ id: randomSha(), message: `${defaults.title}` }],
      };
    case 'tag_push': {
      const version = nextVersionFor(repo);
      return {
        object_kind: 'tag_push',
        user_name: 'release-bot',
        ref: `refs/tags/${version}`,
        checkout_sha: randomSha(),
        message: `Release ${version}`,
      };
    }
    case 'pipeline':
      return {
        object_kind: 'pipeline',
        user_name: 'gitlab-ci',
        ref: mr?.sourceBranch ?? defaults.sourceBranch,
        object_attributes: { status: 'success' },
      };
  }
}
