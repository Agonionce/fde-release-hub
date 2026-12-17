import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG,
  DEFAULT_TRUNK_WORKFLOW_CONFIG,
  DEMO_BUSINESSES,
  DEMO_PLAYBOOKS,
  DEMO_RELEASES,
  DEMO_REQUIREMENTS,
  BusinessDetailSchema,
  DemoPlaybookSchema,
  ReleaseDetailSchema,
  RequirementDetailSchema,
  aggregateRequirementStatus,
  classifyBranchRole,
  computeSingleMrStatus,
  extractRequirementKeys,
  isBackMergeMR,
  matchesReleaseTagPattern,
} from '../src/index';

describe('@fde/shared contract & state-machine primitives', () => {
  it('aggregates multi-repo tracks via shortest-plank rule and surfaces rollback alerts', () => {
    const result1 = aggregateRequirementStatus([
      { status: 'RELEASED', rollbackInfo: null },
      { status: 'TESTING', rollbackInfo: null },
    ]);
    expect(result1).toEqual({ status: 'TESTING', hasRollbackAlert: false });

    const result2 = aggregateRequirementStatus([
      {
        status: 'MERGED',
        rollbackInfo: {
          rolledBackFromVersion: 'v1.1.0',
          rolledBackToVersion: 'v1.0.0',
          reason: 'bug',
          occurredAt: '2026-12-17T00:00:00.000Z',
        },
      },
      { status: 'RELEASED', rollbackInfo: null },
    ]);
    expect(result2).toEqual({ status: 'MERGED', hasRollbackAlert: true });
  });

  it('maps single MR states accurately to 5 canonical stages', () => {
    expect(
      computeSingleMrStatus({
        state: 'OPEN',
        isDraft: true,
        ciStatus: 'RUNNING',
        reviewStatus: 'PENDING',
      })
    ).toBe('DEVELOPING');

    expect(
      computeSingleMrStatus({
        state: 'OPEN',
        isDraft: false,
        ciStatus: 'RUNNING',
        reviewStatus: 'PENDING',
      })
    ).toBe('TESTING');

    expect(
      computeSingleMrStatus({
        state: 'OPEN',
        isDraft: false,
        ciStatus: 'SUCCESS',
        reviewStatus: 'APPROVED',
      })
    ).toBe('PENDING_MERGE');

    expect(
      computeSingleMrStatus({
        state: 'MERGED',
        isDraft: false,
        ciStatus: 'SUCCESS',
        reviewStatus: 'APPROVED',
      })
    ).toBe('MERGED');
  });

  it('extracts normalized requirement keys without false partial matches', () => {
    expect(
      extractRequirementKeys(
        ['feat/pay-101-fx-export', 'chore: sync PAY-102 and OTHER-999, pay-101'],
        'PAY'
      )
    ).toEqual(['PAY-101', 'PAY-102']);
  });

  it('classifies branches and detects back-merge MRs cleanly', () => {
    expect(
      classifyBranchRole(
        'release/1.2.0',
        'BRANCH_RELEASE',
        DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG
      )
    ).toBe('RELEASE');
    expect(
      classifyBranchRole(
        'hotfix/1.2.1-PAY-101',
        'BRANCH_RELEASE',
        DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG
      )
    ).toBe('HOTFIX');
    expect(
      isBackMergeMR(
        'main',
        'develop',
        'BRANCH_RELEASE',
        DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG
      )
    ).toBe(true);
    expect(
      isBackMergeMR(
        'feat/PAY-101',
        'develop',
        'BRANCH_RELEASE',
        DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG
      )
    ).toBe(false);
    expect(matchesReleaseTagPattern('build-261217.1', DEFAULT_TRUNK_WORKFLOW_CONFIG)).toBe(
      true
    );
  });

  it('validates all built-in DEMO_FIXTURES against Zod schemas', () => {
    for (const b of DEMO_BUSINESSES) {
      expect(() => BusinessDetailSchema.parse(b)).not.toThrow();
    }
    for (const r of DEMO_REQUIREMENTS) {
      expect(() => RequirementDetailSchema.parse(r)).not.toThrow();
    }
    for (const rel of DEMO_RELEASES) {
      expect(() => ReleaseDetailSchema.parse(rel)).not.toThrow();
    }
    for (const pb of DEMO_PLAYBOOKS) {
      expect(() => DemoPlaybookSchema.parse(pb)).not.toThrow();
    }
  });
});
