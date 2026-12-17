import {
  classifyBranchRole, extractVersionFromBranch, isBackMergeMR, matchesReleaseTagPattern,
  type ReleasePublishedWebhookEvent, type ReleaseType, type Repository,
  type TagPushedWebhookEvent, type WorkflowMode,
} from '@fde/shared';
import { AppError } from '../lib/http';

export type PublicationEvent = TagPushedWebhookEvent | ReleasePublishedWebhookEvent;
export interface Publication {
  releaseType: ReleaseType;
  version: string;
  tagName: string | null;
  branchName: string;
  commitSha: string;
  notes: string;
  mergedToStable: boolean;
}

export type MergeKind = 'BACK_MERGE' | 'RELEASE_TO_STABLE' | 'HOTFIX' | 'INTEGRATION' | 'OTHER';

export interface IReleaseWorkflowStrategy {
  cutVersion(repo: Repository, branch: string): string | null;
  mergeKind(repo: Repository, source: string, target: string): MergeKind;
  publication(repo: Repository, event: PublicationEvent, hotfixOnStable: boolean): Publication;
}

function releaseInput(event: PublicationEvent) {
  if (event.eventType === 'tag.pushed') {
    return {
      version: event.tagName, tagName: event.tagName, branchName: event.targetBranch,
      commitSha: event.commitSha, notes: event.message,
    };
  }
  return {
    version: event.version, branchName: event.branchName, commitSha: event.commitSha,
    tagName: event.tagName ?? null, notes: event.notes, // defensive-ok: releases can be published without a tag
  };
}

function validateTag(tag: string, repo: Repository) {
  // defensive-ok: enforce the repository's configured publication convention at webhook ingress
  if (!matchesReleaseTagPattern(tag, repo.workflowConfig)) {
    throw new AppError('VALIDATION_ERROR', `Invalid release tag "${tag}" for ${repo.name}`);
  }
}

export class TrunkBasedReleaseStrategy implements IReleaseWorkflowStrategy {
  cutVersion() { return null; }

  mergeKind(repo: Repository, source: string, target: string): MergeKind {
    if (target !== repo.workflowConfig.trunkBranch) return 'OTHER';
    return classifyBranchRole(source, repo.workflowMode, repo.workflowConfig) === 'HOTFIX'
      ? 'HOTFIX' : 'INTEGRATION';
  }

  publication(repo: Repository, event: PublicationEvent, hotfixOnStable: boolean): Publication {
    const input = releaseInput(event);
    const role = classifyBranchRole(input.branchName, repo.workflowMode, repo.workflowConfig);
    if (role === 'HOTFIX') return { ...input, releaseType: 'HOTFIX', mergedToStable: true };
    // defensive-ok: a feature branch tag cannot publish unrelated mainline work
    if (role !== 'TRUNK') throw new AppError('VALIDATION_ERROR', 'Expected a trunk release');
    // defensive-ok: for an untagged trunk release the supplied version is the build tag
    const tagName = input.tagName ?? input.version;
    validateTag(tagName, repo);
    return {
      ...input, tagName, version: tagName, mergedToStable: true,
      releaseType: hotfixOnStable ? 'HOTFIX' : 'TRUNK_TAG',
    };
  }
}

export class BranchReleaseStrategy implements IReleaseWorkflowStrategy {
  cutVersion(repo: Repository, branch: string) {
    const role = classifyBranchRole(branch, repo.workflowMode, repo.workflowConfig);
    return role === 'RELEASE' ? extractVersionFromBranch(branch, repo.workflowConfig) : null;
  }

  mergeKind(repo: Repository, source: string, target: string): MergeKind {
    const { workflowMode, workflowConfig } = repo;
    if (isBackMergeMR(source, target, workflowMode, workflowConfig)) return 'BACK_MERGE';
    const from = classifyBranchRole(source, workflowMode, workflowConfig);
    const to = classifyBranchRole(target, workflowMode, workflowConfig);
    if (from === 'RELEASE' && to === 'STABLE') return 'RELEASE_TO_STABLE';
    if (from === 'HOTFIX' && to === 'STABLE') return 'HOTFIX';
    return to === 'TRUNK' || to === 'RELEASE' ? 'INTEGRATION' : 'OTHER';
  }

  publication(repo: Repository, event: PublicationEvent, hotfixOnStable: boolean): Publication {
    const input = releaseInput(event);
    const role = classifyBranchRole(input.branchName, repo.workflowMode, repo.workflowConfig);
    if (input.tagName !== null) validateTag(input.tagName, repo);
    if (role === 'HOTFIX' || (role === 'STABLE' && hotfixOnStable)) {
      return { ...input, releaseType: 'HOTFIX', mergedToStable: true };
    }
    // defensive-ok: a release can be published from a release branch or tagged on stable
    if (role !== 'RELEASE' && role !== 'STABLE') {
      throw new AppError('VALIDATION_ERROR', 'Expected a release or stable branch');
    }
    // A GitLab tag push on stable can follow a cut without supplying the source branch.
    const branchName = role === 'STABLE'
      ? repo.workflowConfig.releaseBranchPrefix + input.version.replace(/^v/, '')
      : input.branchName;
    return {
      ...input, branchName, releaseType: 'RELEASE_BRANCH',
      mergedToStable: role === 'STABLE' || event.eventType === 'release.published',
    };
  }
}

export const workflows: Record<WorkflowMode, IReleaseWorkflowStrategy> = {
  TRUNK_BASED: new TrunkBasedReleaseStrategy(),
  BRANCH_RELEASE: new BranchReleaseStrategy(),
};
