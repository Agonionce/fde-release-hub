import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_PLAYBOOKS, type DemoPlaybook } from '@fde/shared';
import { MockReleaseHubEngine } from '../src/lib/mock/engine';
import { ApiClientError } from '../src/lib/api-error';

function playbook(id: string): DemoPlaybook {
  const found = DEMO_PLAYBOOKS.find((p) => p.id === id);
  if (!found) throw new Error(`missing playbook ${id}`);
  return found;
}

function runStep(engine: MockReleaseHubEngine, pb: DemoPlaybook, stepNumber: number) {
  const step = pb.steps.find((s) => s.stepNumber === stepNumber);
  if (!step) throw new Error(`missing step ${stepNumber}`);
  if (step.action.kind === 'WEBHOOK') {
    return engine.ingestNormalizedWebhook(step.action.event);
  }
  const latest = engine.listReleases(pb.businessId, {
    repoId: step.action.repoId,
    status: 'PUBLISHED',
  })[0];
  if (!latest) throw new Error('no published release');
  return engine.rollbackRelease(latest.id, { reason: step.action.reason, operator: 'tester' });
}

function requirementByKey(engine: MockReleaseHubEngine, businessId: string, key: string) {
  const found = engine.listRequirements(businessId).find((r) => r.key === key);
  if (!found) throw new Error(`missing ${key}`);
  return found;
}

describe('MockReleaseHubEngine — contract state machine', () => {
  let engine: MockReleaseHubEngine;

  beforeEach(() => {
    engine = new MockReleaseHubEngine();
  });

  it('seeds business summaries with live aggregates', () => {
    const businesses = engine.listBusinesses();
    const pay = businesses.find((b) => b.key === 'PAY');
    expect(pay?.repoCount).toBe(2);
    expect(pay?.requirementCount).toBe(4);
    expect(pay?.releasedRequirementCount).toBe(1);
  });

  it('playbook 1: trunk flow walks GRW-203 through all five statuses and releases GRW-202 with it', () => {
    const pb = playbook('pb_trunk_e2e');
    runStep(engine, pb, 1);
    expect(requirementByKey(engine, 'biz_grw', 'GRW-203').status).toBe('DEVELOPING');
    runStep(engine, pb, 2);
    expect(requirementByKey(engine, 'biz_grw', 'GRW-203').status).toBe('TESTING');
    runStep(engine, pb, 3);
    expect(requirementByKey(engine, 'biz_grw', 'GRW-203').status).toBe('PENDING_MERGE');
    runStep(engine, pb, 4);
    expect(requirementByKey(engine, 'biz_grw', 'GRW-203').status).toBe('MERGED');
    const result = runStep(engine, pb, 5);
    expect('affectedRelease' in result && result.affectedRelease?.version).toBe('build-261217.1');
    const release = engine.listReleases('biz_grw')[0]!;
    expect(release.releaseType).toBe('TRUNK_TAG');
    expect(release.requirements.map((r) => r.key).sort()).toEqual(['GRW-202', 'GRW-203']);
    expect(requirementByKey(engine, 'biz_grw', 'GRW-203').publishedVersions[0]?.version).toBe('build-261217.1');
  });

  it('playbook 2: shortest-plank keeps PAY-102 MERGED until both repos ship; back-merge never regresses', () => {
    const pb = playbook('pb_branch_multirepo');
    runStep(engine, pb, 1);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-102').status).toBe('PENDING_MERGE');
    runStep(engine, pb, 2);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-102').status).toBe('MERGED');
    runStep(engine, pb, 3);
    const afterApi = requirementByKey(engine, 'biz_pay', 'PAY-102');
    expect(afterApi.status).toBe('MERGED');
    expect(afterApi.tracks.filter((t) => t.status === 'RELEASED')).toHaveLength(1);
    expect(engine.getBusiness('biz_pay').repositories.find((r) => r.name === 'pay-api')?.needsBackMerge).toBe(true);
    runStep(engine, pb, 4);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-102').status).toBe('RELEASED');
    const backMerge = runStep(engine, pb, 5);
    expect('affectedRequirements' in backMerge && backMerge.affectedRequirements).toEqual([]);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-102').status).toBe('RELEASED');
    const api = engine.getBusiness('biz_pay').repositories.find((r) => r.name === 'pay-api');
    expect(api?.needsBackMerge).toBe(false);
    const apiRelease = engine.listReleases('biz_pay', { repoId: 'repo_pay_api' })[0];
    expect(apiRelease?.backMergedToTrunk).toBe(true);
  });

  it('playbook 3: rollback raises an alert, hotfix restores RELEASED and flags back-merge', () => {
    const pb = playbook('pb_rollback_hotfix');
    const rollback = runStep(engine, pb, 1);
    expect('rolledBackRelease' in rollback && rollback.rolledBackRelease.status).toBe('ROLLED_BACK');
    const alerted = requirementByKey(engine, 'biz_pay', 'PAY-101');
    expect(alerted.status).toBe('MERGED');
    expect(alerted.hasRollbackAlert).toBe(true);
    expect(engine.listNotifications('biz_pay')[0]?.triggerEvent).toBe('RELEASE_ROLLED_BACK');

    runStep(engine, pb, 2);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-101').hasRollbackAlert).toBe(true);
    runStep(engine, pb, 3);
    const restored = requirementByKey(engine, 'biz_pay', 'PAY-101');
    expect(restored.status).toBe('RELEASED');
    expect(restored.hasRollbackAlert).toBe(false);
    expect(restored.publishedVersions.map((v) => `${v.repoName}@${v.version}`).sort()).toEqual([
      'pay-api@v1.1.1',
      'pay-web@v1.1.0',
    ]);
    const detail = engine.getRequirement(restored.id);
    expect(detail.releaseHistory.some((r) => r.releaseStatus === 'ROLLED_BACK')).toBe(true);
    // PAY-102 api track is MERGED but unrelated to the hotfix: must not be swept in.
    expect(requirementByKey(engine, 'biz_pay', 'PAY-102').tracks.find((t) => t.repoName === 'pay-api')?.status).toBe('MERGED');
  });

  it('rejects rolling back a release that is not PUBLISHED with INVALID_STATE_TRANSITION', () => {
    engine.rollbackRelease('rel_pay_api_110', { reason: 'first', operator: 'qa' });
    expect(() => engine.rollbackRelease('rel_pay_api_110', { reason: 'again', operator: 'qa' })).toThrowError(
      ApiClientError
    );
    try {
      engine.rollbackRelease('rel_pay_api_110', { reason: 'again', operator: 'qa' });
    } catch (error) {
      expect((error as ApiClientError).code).toBe('INVALID_STATE_TRANSITION');
      expect((error as ApiClientError).status).toBe(409);
    }
  });

  it('auto-creates unknown requirement keys from branch names', () => {
    engine.ingestNormalizedWebhook({
      eventType: 'branch.created',
      repoId: 'repo_pay_web',
      actor: 'dev',
      branchName: 'feat/PAY-150-new-checkout',
      baseBranch: 'develop',
      headSha: 'abcd1234',
    });
    const created = requirementByKey(engine, 'biz_pay', 'PAY-150');
    expect(created.status).toBe('DEVELOPING');
    expect(created.tracks[0]?.activeBranch).toBe('feat/PAY-150-new-checkout');
  });

  it('onboards a business with repositories and rejects duplicate keys', () => {
    const created = engine.createBusiness({
      key: 'ops',
      name: '运维平台',
      description: '',
      repositories: [{ name: 'ops-api', platform: 'GITLAB', repoUrl: 'https://x/ops-api', workflowMode: 'TRUNK_BASED' }],
    });
    expect(created.key).toBe('OPS');
    expect(created.repositories[0]?.workflowConfig.tagPattern).toBe('^build-\\d{6}\\.\\d+$');
    expect(() => engine.createBusiness({ key: 'OPS', name: 'dup', description: '', repositories: [] })).toThrow(
      /已存在/
    );
  });

  it('translates GitLab merge request hooks through the adapter', () => {
    const result = engine.ingestGitLabWebhook('repo_pay_api', {
      object_kind: 'merge_request',
      user_name: 'wangwu',
      object_attributes: {
        iid: 130,
        action: 'open',
        title: 'feat(PAY-104): Apple Pay token verify',
        source_branch: 'feat/PAY-104-applepay',
        target_branch: 'develop',
        head_pipeline_status: 'running',
      },
    });
    expect(result.processedCount).toBe(1);
    expect(requirementByKey(engine, 'biz_pay', 'PAY-104').status).toBe('TESTING');
  });
});
