import {
  CIStatus,
  MergeRequestState,
  REQUIREMENT_STATUS_META,
  RepositoryWorkflowConfig,
  RequirementStatus,
  ReviewStatus,
  RollbackInfo,
  WorkflowMode,
} from './domain';

export type BranchRole = 'TRUNK' | 'STABLE' | 'RELEASE' | 'HOTFIX' | 'FEATURE';

export interface TrackAggregationInput {
  status: RequirementStatus;
  rollbackInfo?: RollbackInfo | null;
}

/**
 * Compare two canonical requirement statuses by lifecycle rank (1..5).
 */
export function compareRequirementStatus(
  a: RequirementStatus,
  b: RequirementStatus
): number {
  return REQUIREMENT_STATUS_META[a].rank - REQUIREMENT_STATUS_META[b].rank;
}

/**
 * Shortest-Plank (木桶最短板) Multi-Repo Status Aggregation Algorithm.
 * - If a requirement has 0 tracks yet, defaults to DEVELOPING.
 * - Across N >= 1 repository tracks, the overall requirement status equals the minimum-rank track status.
 * - If any track carries active rollbackInfo, `hasRollbackAlert` is true.
 */
export function aggregateRequirementStatus(tracks: readonly TrackAggregationInput[]): {
  status: RequirementStatus;
  hasRollbackAlert: boolean;
} {
  if (tracks.length === 0) {
    return { status: 'DEVELOPING', hasRollbackAlert: false };
  }

  let minStatus: RequirementStatus = tracks[0]!.status;
  let hasRollbackAlert = Boolean(tracks[0]!.rollbackInfo);

  for (let i = 1; i < tracks.length; i += 1) {
    const current = tracks[i]!;
    if (compareRequirementStatus(current.status, minStatus) < 0) {
      minStatus = current.status;
    }
    if (current.rollbackInfo) {
      hasRollbackAlert = true;
    }
  }

  return { status: minStatus, hasRollbackAlert };
}

/**
 * Derive single-MR lifecycle status from MR attributes.
 */
export function computeSingleMrStatus(mr: {
  state: MergeRequestState;
  isDraft: boolean;
  ciStatus: CIStatus;
  reviewStatus: ReviewStatus;
  labels?: readonly string[];
}): RequirementStatus {
  if (mr.state === 'MERGED') {
    return 'MERGED';
  }
  if (mr.state === 'CLOSED') {
    return 'DEVELOPING';
  }
  if (mr.isDraft) {
    return 'DEVELOPING';
  }
  if (mr.ciStatus === 'FAILED' || mr.reviewStatus === 'CHANGES_REQUESTED') {
    return 'DEVELOPING';
  }

  const normalizedLabels = (mr.labels ?? []).map((l) => l.toLowerCase());
  const isApproved =
    mr.reviewStatus === 'APPROVED' ||
    normalizedLabels.includes('approved') ||
    normalizedLabels.includes('ready-to-merge');

  if (mr.ciStatus === 'SUCCESS' && isApproved) {
    return 'PENDING_MERGE';
  }

  return 'TESTING';
}

/**
 * Extract normalized requirement keys (e.g. ["PAY-101", "PAY-102"]) for a given business prefix
 * from branch names, MR titles, descriptions, or commit messages.
 */
export function extractRequirementKeys(
  texts: readonly (string | null | undefined)[],
  businessKey: string
): string[] {
  const escapedKey = businessKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|[^A-Za-z0-9])(${escapedKey}-\\d+)(?![0-9])`, 'gi');
  const found = new Set<string>();

  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(pattern)) {
      const token = match[1];
      if (token) {
        found.add(token.toUpperCase());
      }
    }
  }

  return Array.from(found);
}

/**
 * Classify a branch name according to the repository's configured workflow rules.
 */
export function classifyBranchRole(
  branchName: string,
  workflowMode: WorkflowMode,
  config: RepositoryWorkflowConfig
): BranchRole {
  if (workflowMode === 'BRANCH_RELEASE') {
    if (branchName === config.stableBranch) return 'STABLE';
    if (branchName === config.trunkBranch) return 'TRUNK';
    if (branchName.startsWith(config.releaseBranchPrefix)) return 'RELEASE';
    if (branchName.startsWith(config.hotfixBranchPrefix)) return 'HOTFIX';
    return 'FEATURE';
  }

  // TRUNK_BASED
  if (branchName === config.trunkBranch) return 'TRUNK';
  if (branchName.startsWith(config.hotfixBranchPrefix)) return 'HOTFIX';
  if (branchName.startsWith(config.releaseBranchPrefix)) return 'RELEASE';
  return 'FEATURE';
}

/**
 * Detect whether a Merge Request is a system synchronization Back-Merge
 * (e.g. `main -> develop` or `release/x.x.x -> develop` in BRANCH_RELEASE mode).
 * Back-merge MRs must NOT regress already-RELEASED requirements back to TESTING/MERGED.
 */
export function isBackMergeMR(
  sourceBranch: string,
  targetBranch: string,
  workflowMode: WorkflowMode,
  config: RepositoryWorkflowConfig
): boolean {
  if (workflowMode !== 'BRANCH_RELEASE') {
    return false;
  }
  if (targetBranch !== config.trunkBranch) {
    return false;
  }
  return (
    sourceBranch === config.stableBranch ||
    sourceBranch.startsWith(config.releaseBranchPrefix)
  );
}

/**
 * Validate whether a git tag matches the repository's release tag naming convention.
 */
export function matchesReleaseTagPattern(
  tagName: string,
  config: RepositoryWorkflowConfig
): boolean {
  try {
    const regex = new RegExp(config.tagPattern);
    return regex.test(tagName);
  } catch {
    return false;
  }
}

/**
 * Extract clean version string from a release branch or hotfix branch name
 * (e.g. 'release/1.2.0' -> '1.2.0', 'hotfix/1.2.1-PAY-105' -> '1.2.1').
 */
export function extractVersionFromBranch(
  branchName: string,
  config: RepositoryWorkflowConfig
): string {
  if (branchName.startsWith(config.releaseBranchPrefix)) {
    return branchName.slice(config.releaseBranchPrefix.length) || branchName;
  }
  if (branchName.startsWith(config.hotfixBranchPrefix)) {
    const rest = branchName.slice(config.hotfixBranchPrefix.length);
    const semverMatch = rest.match(/^v?\d+\.\d+\.\d+(?:\.[0-9]+)?/);
    return semverMatch?.[0] ?? (rest || branchName);
  }
  return branchName;
}
