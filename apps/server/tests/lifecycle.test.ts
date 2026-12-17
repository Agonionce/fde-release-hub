import { assert, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { DEMO_PLAYBOOKS } from '@fde/shared';
import { request, testApp, webhook } from './api';

const repoId = 'repo_pay_api';

function requirement(app: FastifyInstance, id: string) {
  return request(app, 'getRequirement', `/api/requirements/${id}`);
}

async function payApi(app: FastifyInstance) {
  const business = await request(app, 'getBusiness', '/api/businesses/biz_pay');
  return business.repositories.find((repo) => repo.id === repoId)!;
}

async function playbook(app: FastifyInstance, id: string) {
  const books = await request(app, 'listPlaybooks', '/api/simulator/playbooks');
  expect(books).toEqual(DEMO_PLAYBOOKS);
  const { steps } = books.find((book) => book.id === id)!;
  function runWebhook(step: number) {
    const { action } = steps[step - 1]!;
    assert(action.kind === 'WEBHOOK');
    return webhook(app, action.event);
  }
  return { steps, runWebhook };
}

describe('Simulator playbooks', () => {
  it('takes GRW-203 through all five stages and ships both pending merges on one trunk tag', async () => {
    const app = await testApp();
    const { runWebhook } = await playbook(app, 'pb_trunk_e2e');
    const stages = ['DEVELOPING', 'TESTING', 'PENDING_MERGE', 'MERGED', 'RELEASED'];
    const events = [];
    for (const [index, status] of stages.entries()) {
      const result = await runWebhook(index + 1);
      events.push(result);
      expect(result.affectedRequirements).toContainEqual(expect.objectContaining({ key: 'GRW-203', status }));
      expect((await requirement(app, 'req_grw_203')).status).toBe(status);
    }

    expect(events[1]!.notificationsSent).toContainEqual(expect.objectContaining({
      triggerEvent: 'REQUIREMENT_STATUS_CHANGED', requirementKeys: ['GRW-203'],
    }));
    const published = events[4]!;
    expect(published.affectedRelease).toMatchObject({
      releaseType: 'TRUNK_TAG', version: 'build-261217.1', status: 'PUBLISHED', mergedToStable: true,
    });
    expect(published.affectedRelease!.requirements.map((item) => item.key).sort())
      .toEqual(['GRW-202', 'GRW-203']);
    expect(published.notificationsSent).toContainEqual(expect.objectContaining({
      triggerEvent: 'RELEASE_PUBLISHED', releaseVersion: 'build-261217.1', deliveryMode: 'DRY_RUN_RECORDED',
    }));

    const requirement203 = await requirement(app, 'req_grw_203');
    expect(requirement203.branches).toMatchObject([{ name: 'feat/GRW-203-poster-qrcode', headSha: '1030aaaa' }]);
    expect(requirement203.mergeRequests).toMatchObject([{
      externalMrId: '49', state: 'MERGED', ciStatus: 'SUCCESS', reviewStatus: 'APPROVED', mergeCommitSha: '2030bbbb',
    }]);
    expect(requirement203.timeline.map((event) => event.id)).toEqual(
      expect.arrayContaining(events.flatMap((event) => event.eventIds))
    );
    expect(requirement203.publishedVersions).toMatchObject([{
      releaseId: published.affectedRelease!.id, version: 'build-261217.1', releaseType: 'TRUNK_TAG',
    }]);
    expect((await requirement(app, 'req_grw_202')).status).toBe('RELEASED');
  });

  it('keeps PAY-102 at the slower track until both repositories publish and protects it on sync', async () => {
    const app = await testApp();
    const { runWebhook } = await playbook(app, 'pb_branch_multirepo');
    const current = () => requirement(app, 'req_pay_102');
    expect((await current()).status).toBe('TESTING');
    await runWebhook(1);
    expect((await current()).status).toBe('PENDING_MERGE');
    await runWebhook(2);
    expect((await current()).status).toBe('MERGED');

    const api = await runWebhook(3);
    expect(api.affectedRelease).toMatchObject({
      releaseType: 'RELEASE_BRANCH', status: 'PUBLISHED', version: 'v1.2.0',
      requirements: [{ key: 'PAY-102', overallStatus: 'MERGED', repoTrackStatus: 'RELEASED' }],
    });
    expect(await current()).toMatchObject({
      status: 'MERGED', publishedVersions: [{ repoId, version: 'v1.2.0' }],
    });
    await runWebhook(4);
    const released = await current();
    expect(released.status).toBe('RELEASED');
    expect(released.publishedVersions.map((item) => item.repoId).sort()).toEqual([repoId, 'repo_pay_web']);

    const sync = await runWebhook(5);
    expect(sync.notificationsSent.map((note) => note.triggerEvent)).toEqual(['BACK_MERGE_COMPLETED']);
    expect(await current()).toMatchObject({ status: 'RELEASED', publishedVersions: released.publishedVersions });
    const release = await request(app, 'getRelease', `/api/releases/${api.affectedRelease!.id}`);
    expect(release.backMergedToTrunk).toBe(true);
    expect(release.mergeRequests).toContainEqual(expect.objectContaining({
      externalMrId: '120', state: 'MERGED', isBackMerge: true,
    }));
    expect(await payApi(app)).toMatchObject({ needsBackMerge: false, lastBackMergedAt: expect.any(String) });
  });

  it('rolls back one repository, records the alert and preserves the old version after hotfix recovery', async () => {
    const app = await testApp();
    const { steps, runWebhook } = await playbook(app, 'pb_rollback_hotfix');
    const { action } = steps[0]!;
    assert(action.kind === 'ROLLBACK_LATEST_RELEASE');
    const releases = await request(app, 'listReleases',
      `/api/businesses/biz_pay/releases?repoId=${action.repoId}&status=PUBLISHED`);
    expect(releases).toMatchObject([{ id: 'rel_pay_api_110' }]);
    const rollback = await request(app, 'rollbackRelease', `/api/releases/${releases[0]!.id}/rollback`,
      { reason: action.reason });
    expect(rollback.activeTargetVersion).toBeNull();
    expect(rollback.rolledBackRelease).toMatchObject({
      status: 'ROLLED_BACK', rollbackReason: action.reason, rolledBackToVersion: null, rolledBackAt: expect.any(String),
    });
    expect(rollback.affectedRequirements).toMatchObject([{
      key: 'PAY-101', status: 'MERGED', hasRollbackAlert: true, publishedVersions: [{ repoId: 'repo_pay_web' }],
    }]);
    const track = rollback.affectedRequirements[0]!.tracks.find((item) => item.repoId === repoId);
    expect(track).toMatchObject({
      status: 'MERGED', publishedVersion: null, publishedReleaseId: null, publishedAt: null,
      rollbackInfo: {
        rolledBackFromVersion: 'v1.1.0', rolledBackToVersion: null, reason: action.reason,
        occurredAt: rollback.rolledBackRelease.rolledBackAt,
      },
    });
    expect((await payApi(app)).latestPublishedVersion).toBeNull();
    const alert = rollback.notificationsSent.find((note) => note.triggerEvent === 'RELEASE_ROLLED_BACK');
    expect(alert).toMatchObject({
      deliveryMode: 'DRY_RUN_RECORDED', card: { headerTemplate: 'red' }, requirementKeys: ['PAY-101'],
    });
    const history = await request(app, 'listNotifications', '/api/businesses/biz_pay/notifications');
    expect(history).toContainEqual(alert);

    await runWebhook(2);
    expect((await payApi(app)).needsBackMerge).toBe(true);
    expect((await requirement(app, 'req_pay_101')).hasRollbackAlert).toBe(true);
    const hotfix = await runWebhook(3);
    expect(hotfix.affectedRelease).toMatchObject({
      status: 'PUBLISHED', releaseType: 'HOTFIX', version: 'v1.1.1', requirements: [{ key: 'PAY-101' }],
    });
    expect(hotfix.notificationsSent.map((note) => note.triggerEvent))
      .toEqual(expect.arrayContaining(['HOTFIX_PUBLISHED', 'BACK_MERGE_REQUIRED']));
    expect(await payApi(app)).toMatchObject({ needsBackMerge: true, latestPublishedVersion: 'v1.1.1' });
    const restored = await requirement(app, 'req_pay_101');
    expect(restored).toMatchObject({ status: 'RELEASED', hasRollbackAlert: false });
    expect(restored.tracks.find((item) => item.repoId === repoId)).toMatchObject({
      status: 'RELEASED', publishedVersion: 'v1.1.1', rollbackInfo: null,
    });
    expect(restored.publishedVersions.map((item) => [item.repoId, item.version]).sort())
      .toEqual([[repoId, 'v1.1.1'], ['repo_pay_web', 'v1.1.0']]);
    expect(restored.releaseHistory).toHaveLength(3);
    expect(restored.releaseHistory).toContainEqual(expect.objectContaining({
      releaseId: 'rel_pay_api_110', releaseStatus: 'ROLLED_BACK',
    }));
  });
});

describe('Release branch membership', () => {
  it('snapshots the cut, includes late release fixes and leaves new develop merges for the next version', async () => {
    const app = await testApp();
    const branchName = 'release/1.2.0';
    const cut = await webhook(app, { eventType: 'branch.created', repoId, branchName, baseBranch: 'develop' });
    expect(cut.affectedRelease).toMatchObject({
      status: 'IN_PROGRESS', releaseType: 'RELEASE_BRANCH', mergedToStable: false, requirements: [{ key: 'PAY-102' }],
    });
    const refund = await requirement(app, 'req_pay_102');
    expect(refund.tracks.find((track) => track.repoId === repoId)!.candidateVersion).toBe('1.2.0');

    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '112',
      sourceBranch: 'feat/PAY-103-unionpay-idempotency', targetBranch: 'develop',
    });
    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '113', sourceBranch: 'fix/PAY-104', targetBranch: branchName,
    });
    expect((await requirement(app, 'req_pay_104')).tracks[0]!.candidateVersion).toBe('1.2.0');
    const merge = await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '114', sourceBranch: branchName, targetBranch: 'main',
    });
    expect(merge.affectedRelease).toMatchObject({
      id: cut.affectedRelease!.id, status: 'PUBLISHED', mergedToStable: true,
    });
    expect(merge.affectedRelease!.requirements.map((item) => item.key).sort()).toEqual(['PAY-102', 'PAY-104']);
    expect(await requirement(app, 'req_pay_102')).toMatchObject({
      status: 'TESTING', publishedVersions: [{ repoId, releaseId: cut.affectedRelease!.id }],
    });
    expect(await requirement(app, 'req_pay_104')).toMatchObject({
      status: 'RELEASED', tracks: [{ candidateVersion: null }],
    });
    expect(await requirement(app, 'req_pay_103')).toMatchObject({ status: 'MERGED', publishedVersions: [] });
  });

  it.each(['main', 'release/1.1.0'])('ignores historical keys throughout a %s → develop sync', async (sourceBranch) => {
    const app = await testApp();
    const sync = { repoId, sourceBranch, targetBranch: 'develop', externalMrId: '140', title: 'Sync PAY-101' };
    const before = await requirement(app, 'req_pay_101');
    await webhook(app, { eventType: 'mr.opened', ...sync });
    expect((await requirement(app, 'req_pay_101')).status).toBe('RELEASED');
    await webhook(app, { eventType: 'mr.updated', repoId, externalMrId: sync.externalMrId, ciStatus: 'FAILED' });
    expect((await requirement(app, 'req_pay_101')).status).toBe('RELEASED');
    await webhook(app, { eventType: 'mr.merged', ...sync });
    expect(await requirement(app, 'req_pay_101')).toMatchObject({
      status: 'RELEASED', publishedVersions: before.publishedVersions, hasRollbackAlert: false,
    });
  });

  it('rolls back to the previous published version while the web track is still testing', async () => {
    const app = await testApp();
    const published = await webhook(app, {
      eventType: 'release.published', repoId, branchName: 'release/1.2.0', version: 'v1.2.0',
      occurredAt: '2026-12-17T12:00:00.000Z',
    });
    const result = await request(app, 'rollbackRelease', `/api/releases/${published.affectedRelease!.id}/rollback`,
      { reason: 'Rollback API only' });
    expect(result.activeTargetVersion).toBe('v1.1.0');
    expect(result.rolledBackRelease.rolledBackToVersion).toBe('v1.1.0');
    expect((await payApi(app)).latestPublishedVersion).toBe('v1.1.0');
    const alerts = await request(app, 'listRequirements', '/api/businesses/biz_pay/requirements?onlyAlerts=true');
    expect(alerts).toMatchObject([{ key: 'PAY-102', status: 'TESTING', hasRollbackAlert: true }]);
    expect(alerts[0]!.tracks.find((item) => item.repoId === repoId)).toMatchObject({
      status: 'MERGED', rollbackInfo: { rolledBackFromVersion: 'v1.2.0', rolledBackToVersion: 'v1.1.0' },
    });
  });

  it('recognizes a hotfix tag on main and restores rolled-back work beyond the patch MR', async () => {
    const app = await testApp();
    await request(app, 'rollbackRelease', '/api/releases/rel_pay_api_110/rollback', { reason: 'Precision error' });
    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '151', mergeCommitSha: 'abc15100',
      sourceBranch: 'hotfix/1.1.1-PAY-151', targetBranch: 'main',
    });
    const tagged = await webhook(app, {
      eventType: 'tag.pushed', repoId, tagName: 'v1.1.1', targetBranch: 'main', commitSha: 'abc15100',
    });
    expect(tagged.affectedRelease!.releaseType).toBe('HOTFIX');
    expect(tagged.affectedRelease!.requirements.map((item) => item.key).sort()).toEqual(['PAY-101', 'PAY-151']);
    expect(await requirement(app, 'req_pay_101')).toMatchObject({ status: 'RELEASED', hasRollbackAlert: false });
    expect((await requirement(app, 'req_pay_102')).publishedVersions).toEqual([]);
    const result = await request(app, 'rollbackRelease', `/api/releases/${tagged.affectedRelease!.id}/rollback`,
      { reason: 'The earlier release was also rolled back' });
    expect(result.activeTargetVersion).toBeNull();
    expect(result.affectedRequirements.map((item) => item.key).sort()).toEqual(['PAY-101', 'PAY-151']);
  });
});
