import { ApiErrorEnvelopeSchema } from '@fde/shared';
import { describe, expect, it } from 'vitest';
import { expectError, request, testApp, webhook } from './api';

const git = '/api/webhooks/git';
const repoId = 'repo_grw_service';
const trunk = { repoId, targetBranch: 'main' };
const pay = { repoId: 'repo_pay_api' };
const tag = { eventType: 'tag.pushed', ...trunk, tagName: 'build-261217.9' } as const;

describe('Attribution boundaries', () => {
  it('keeps work on the slowest open MR, then releases it after the last merge', async () => {
    const app = await testApp();
    const first = { ...trunk, externalMrId: '80', sourceBranch: 'feature/one' };
    const second = { ...trunk, externalMrId: '81', sourceBranch: 'feature/two' };
    const opened = await webhook(app, {
      ...first, eventType: 'mr.opened', title: 'GRW-999 and grw-999', ciStatus: 'SUCCESS', labels: ['approved'],
    });
    const [item] = opened.affectedRequirements;
    expect(opened.affectedRequirements).toMatchObject([{ key: 'GRW-999', status: 'PENDING_MERGE' }]);
    expect((await webhook(app, {
      ...second, eventType: 'mr.opened', title: 'Other changes', description: 'GRW-999', isDraft: true,
    })).affectedRequirements[0]!.status).toBe('DEVELOPING');
    expect((await webhook(app, { ...first, eventType: 'mr.merged' })).affectedRequirements[0]!.status)
      .toBe('DEVELOPING');
    const published = await webhook(app, tag);
    expect(published.affectedRelease!.requirements.map(r => r.key)).toEqual(['GRW-202']);
    const update = await webhook(app, {
      eventType: 'mr.updated', repoId, externalMrId: '81', isDraft: false, ciStatus: 'RUNNING',
    });
    expect(update.affectedRequirements[0]!.status).toBe('TESTING');
    await webhook(app, { ...second, eventType: 'mr.merged' });
    const publishedNext = await webhook(app, {
      eventType: 'release.published', repoId, branchName: 'main', version: 'build-261217.10',
    });
    expect(publishedNext.affectedRelease!.requirements).toMatchObject([{ key: 'GRW-999', overallStatus: 'RELEASED' }]);
    const release = await request(app, 'getRelease', `/api/releases/${publishedNext.affectedRelease!.id}`);
    expect(release.mergeRequests.map(mr => mr.externalMrId).sort()).toEqual(['80', '81']);
    const detail = await request(app, 'getRequirement', `/api/requirements/${item!.id}`);
    expect(detail.mergeRequests.map(mr => mr.externalMrId).sort()).toEqual(['80', '81']);
    expect(detail.timeline.find(event => event.id === update.eventIds[0])).toMatchObject({
      statusBefore: 'DEVELOPING', statusAfter: 'TESTING',
    });
  });

  it('removes a failed MR from the open set when it merges into another feature', async () => {
    const app = await testApp();
    const feature = { repoId, externalMrId: '351', sourceBranch: 'feat/GRW-351', targetBranch: 'feature/parent' };
    await webhook(app, {
      eventType: 'mr.opened', ...trunk, sourceBranch: 'feature/parent', externalMrId: '350', title: 'GRW-351',
    });
    const failed = await webhook(app, { eventType: 'mr.opened', ...feature, title: 'Child', ciStatus: 'FAILED' });
    expect(failed.affectedRequirements[0]!.status).toBe('DEVELOPING');
    const merged = await webhook(app, { eventType: 'mr.merged', ...feature });
    expect(merged.affectedRequirements[0]!.status).toBe('TESTING');
  });

  it('preserves live status on a push, links commit-only keys, and starts a new cycle on an open MR', async () => {
    const app = await testApp();
    const sourceBranch = 'feature/follow-up';
    const pushed = await webhook(app, {
      eventType: 'commit.pushed', repoId, branchName: sourceBranch, commitMessage: 'Follow up grw-201 and PAY-900',
    });
    expect(pushed.affectedRequirements).toMatchObject([{ key: 'GRW-201', status: 'RELEASED' }]);
    const opened = await webhook(app, {
      eventType: 'mr.opened', ...trunk, sourceBranch, title: 'Follow up', externalMrId: '111',
    });
    expect(opened.affectedRequirements).toMatchObject([{ key: 'GRW-201', status: 'TESTING' }]);
    const detail = await request(app, 'getRequirement', '/api/requirements/req_grw_201');
    expect(detail.releaseHistory).toMatchObject([{ version: 'build-261215.1' }]);
    expect(detail.branches).toMatchObject([{ name: sourceBranch }]);
  });

  it('uses a configured trunk and tag pattern, deduplicates delivery and audits only enabled events', async () => {
    const app = await testApp();
    const team = await request(app, 'createBusiness', '/api/businesses', {
      name: 'Storage', key: 'DB', imConfig: { targetName: 'On call', enabledEvents: ['RELEASE_PUBLISHED'] },
      repositories: [{
        name: 'db', workflowMode: 'TRUNK_BASED', workflowConfig: {
          trunkBranch: 'integration', tagPattern: '^ship-[0-9]+$',
        },
      }],
    });
    const repoId = team.repositories[0]!.id;
    const merge = await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '1', sourceBranch: 'feat/DB-1', targetBranch: 'integration',
    });
    expect(merge.notificationsSent).toEqual([]);
    const push = { ...tag, repoId, tagName: 'ship-1', targetBranch: 'integration' };
    const result = await webhook(app, push);
    expect(result.notificationsSent).toMatchObject([{
      triggerEvent: 'RELEASE_PUBLISHED', requirementKeys: ['DB-1'], targetName: 'On call',
      deliveryMode: 'DRY_RUN_RECORDED', card: { headerTemplate: 'green' },
    }]);
    const replay = await webhook(app, push);
    expect(replay.notificationsSent).toEqual([]);
    expect(replay.affectedRelease).toEqual(result.affectedRelease);
    const rollback = await request(app, 'rollbackRelease', `/api/releases/${result.affectedRelease!.id}/rollback`, {
      reason: 'Check configuration',
    });
    expect(rollback.notificationsSent).toEqual([]);
    expect(await request(app, 'listNotifications', `/api/businesses/${team.id}/notifications`))
      .toEqual(result.notificationsSent);
    expect(await request(app, 'getBusiness', `/api/businesses/${team.id}`)).toMatchObject({
      rollbackAlertCount: 1, releasedRequirementCount: 0,
    });
  });

  it('retains an empty candidate set and merges the same publication into stable once', async () => {
    const app = await testApp();
    const repoId = 'repo_pay_web';
    const branchName = 'release/1.3.0';
    const cut = await webhook(app, { eventType: 'branch.created', branchName, repoId });
    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '94',
      sourceBranch: 'feat/PAY-102-refund-drawer', targetBranch: 'develop',
    });
    const published = await webhook(app, {
      eventType: 'tag.pushed', repoId, targetBranch: branchName, tagName: 'v1.3.0',
    });
    expect(published.affectedRelease).toMatchObject({
      id: cut.affectedRelease!.id, version: 'v1.3.0', status: 'PUBLISHED', requirements: [], mergedToStable: false,
    });
    const sync = await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '200', sourceBranch: branchName, targetBranch: 'main',
    });
    expect(sync.affectedRelease).toMatchObject({
      id: cut.affectedRelease!.id, version: 'v1.3.0', requirements: [], mergedToStable: true,
    });
    expect(sync.notificationsSent.map(n => n.triggerEvent)).toEqual(['BACK_MERGE_REQUIRED']);
    const fix = await request(app, 'getRequirement', '/api/requirements/req_pay_102');
    expect(fix.tracks.find(track => track.repoId === repoId)!.status).toBe('MERGED');
  });
});

describe('Contract errors and rollback targeting', () => {
  it('rejects malformed JSON, invalid filters, unsupported tags and missing resources', async () => {
    const app = await testApp();
    const bad = await app.inject({
      method: 'POST', url: git, headers: { 'content-type': 'application/json' }, payload: '{',
    });
    expect(bad.statusCode).toBe(400);
    expect(ApiErrorEnvelopeSchema.parse(bad.json()).error.code).toBe('VALIDATION_ERROR');
    for (const list of ['requirements', 'releases']) {
      await expectError(app, 'GET', `/api/businesses/biz_pay/${list}?status=invalid`, 400, 'VALIDATION_ERROR');
    }
    for (const list of ['requirements', 'releases', 'notifications', 'webhook-events']) {
      await expectError(app, 'GET', `/api/businesses/missing/${list}`, 404, 'NOT_FOUND');
    }
    await expectError(app, 'POST', git, 400, 'VALIDATION_ERROR', { eventType: 'bogus', repoId });
    await expectError(app, 'POST', git, 400, 'VALIDATION_ERROR', { ...tag, tagName: 'v1.2.3' });
    await expectError(app, 'POST', git, 400, 'VALIDATION_ERROR', { ...tag, targetBranch: 'feature/test' });
    await expectError(app, 'POST', git, 404, 'NOT_FOUND', { ...tag, repoId: 'missing' });
    await expectError(app, 'POST', git, 404, 'NOT_FOUND', { eventType: 'mr.updated', repoId, externalMrId: 'missing' });
    await expectError(app, 'POST', '/api/releases/missing/rollback', 404, 'NOT_FOUND', { reason: 'Missing' });
    expect(await request(app, 'listWebhookEvents', '/api/businesses/biz_grw/webhook-events')).toHaveLength(1);
  });

  it('validates the rollback source and explicit target without persisting failed transitions', async () => {
    const app = await testApp();
    const cut = await webhook(app, { ...pay, eventType: 'branch.created', branchName: 'release/1.2.0' });
    const path = `/api/releases/${cut.affectedRelease!.id}/rollback`;
    const reason = 'Unexpected data';
    await expectError(app, 'POST', path, 409, 'INVALID_STATE_TRANSITION', { reason });
    const publication = {
      ...pay, eventType: 'release.published', branchName: 'release/1.2.0', version: 'v1.2.0',
      occurredAt: '2026-12-17T01:00:00.000Z',
    } as const;
    await webhook(app, publication);
    await expectError(app, 'POST', path, 400, 'VALIDATION_ERROR', { reason: '   ' });
    await expectError(app, 'POST', path, 404, 'NOT_FOUND', { reason, targetReleaseId: 'missing' });
    for (const targetReleaseId of [cut.affectedRelease!.id, 'rel_pay_web_110']) {
      await expectError(app, 'POST', path, 409, 'INVALID_STATE_TRANSITION', { reason, targetReleaseId });
    }
    const result = await request(app, 'rollbackRelease', path, {
      reason, targetReleaseId: 'rel_pay_api_110', operator: 'Jia',
    });
    expect(result.activeTargetVersion).toBe('v1.1.0');
    expect(result.notificationsSent.find(n => n.triggerEvent === 'RELEASE_ROLLED_BACK')!.card)
      .toMatchObject({ headerTemplate: 'red', markdownContent: expect.stringContaining(reason) });
    await expectError(app, 'POST', path, 409, 'INVALID_STATE_TRANSITION', { reason });
    await expectError(app, 'POST', git, 409, 'INVALID_STATE_TRANSITION', publication);
    const events = await request(app, 'listWebhookEvents', '/api/businesses/biz_pay/webhook-events');
    expect(events.filter(e => e.eventType === 'release.rolled_back')).toMatchObject([{ actor: 'Jia' }]);
  });
});
