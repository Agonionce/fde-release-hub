import { ApiErrorEnvelopeSchema, type GitLabRawWebhook } from '@fde/shared';
import { describe, expect, it } from 'vitest';
import { request, testApp } from './api';

describe('GitLab raw webhooks', () => {
  it('tracks a multi-commit push, sparse MR updates, pipeline results, merge and tag publication', async () => {
    const app = await testApp();
    const business = await request(app, 'createBusiness', '/api/businesses', {
      key: 'LAB', name: 'Lab', repositories: [{ name: 'lab-api', workflowMode: 'TRUNK_BASED' }],
    });
    const path = `/api/webhooks/gitlab/${business.repositories[0]!.id}`;
    const send = (hook: GitLabRawWebhook) => request(app, 'ingestGitLabWebhook', path, hook);
    const branches = { source_branch: 'feat/lab-201', target_branch: 'main' };
    const push = await send({
      object_kind: 'push', user_name: 'Mia', ref: `refs/heads/${branches.source_branch}`,
      before: '0'.repeat(40), after: 'abc22222',
      commits: [
        { id: 'abc11111', message: 'Start LAB-201' },
        { id: 'abc22222', message: 'Include lab-202, unrelated PAY-777' },
      ],
    });
    expect(push.processedCount).toBe(3);
    expect(push.eventIds).toHaveLength(3);
    expect(push.affectedRequirements.map((item) => item.key).sort()).toEqual(['LAB-201', 'LAB-202']);
    const events = await request(app, 'listWebhookEvents', `/api/businesses/${business.id}/webhook-events`);
    expect(events.map((item) => item.id).sort()).toEqual([...push.eventIds].sort());
    expect(events.map((item) => item.eventType).sort())
      .toEqual(['branch.created', 'commit.pushed', 'commit.pushed']);
    expect(events.every((item) => item.actor === 'Mia')).toBe(true);

    const opened = await send({
      object_kind: 'merge_request', user_name: 'Mia', labels: [{ title: 'billing' }],
      object_attributes: {
        ...branches, iid: 17, action: 'open', title: 'Update billing', description: 'Includes LAB-202',
        draft: true, head_pipeline_status: 'running',
      },
    });
    expect(opened.affectedRequirements.map((item) => item.status)).toEqual(['DEVELOPING', 'DEVELOPING']);
    const reviewed = await send({
      object_kind: 'merge_request',
      object_attributes: { iid: 17, action: 'update', state: 'opened', draft: false, approved: true },
    });
    expect(reviewed.affectedRequirements.map((item) => item.status)).toEqual(['TESTING', 'TESTING']);
    const pipeline = (status: string) => send({
      object_kind: 'pipeline', object_attributes: { iid: '17', status },
    });
    const failed = await pipeline('failed');
    expect(failed.affectedRequirements.map((item) => item.status)).toEqual(['DEVELOPING', 'DEVELOPING']);
    const success = await pipeline('success');
    expect(success.affectedRequirements.map((item) => item.status)).toEqual(['PENDING_MERGE', 'PENDING_MERGE']);
    expect(success.affectedRequirements[0]!.tracks[0]!.latestMr).toMatchObject({
      externalMrId: '17', title: 'Update billing', isDraft: false,
      labels: ['billing'], ciStatus: 'SUCCESS', reviewStatus: 'APPROVED',
    });

    const merged = await send({
      object_kind: 'merge_request',
      object_attributes: { ...branches, iid: 17, state: 'merged', merge_commit_sha: 'def33333' },
    });
    expect(merged.affectedRequirements.map((item) => item.status)).toEqual(['MERGED', 'MERGED']);
    const publication = await send({
      object_kind: 'tag_push', ref: 'refs/tags/build-261217.3', checkout_sha: 'def33333',
    });
    expect(publication.affectedRelease).toMatchObject({
      status: 'PUBLISHED', releaseType: 'TRUNK_TAG', version: 'build-261217.3', commitSha: 'def33333',
    });
    expect(publication.affectedRequirements.map((item) => item.status)).toEqual(['RELEASED', 'RELEASED']);
  });

  it('does not turn deleted refs into feature work or published releases', async () => {
    const app = await testApp();
    for (const hook of [
      { object_kind: 'push', ref: 'refs/heads/feat/GRW-777', message: 'GRW-777' },
      { object_kind: 'tag_push', ref: 'refs/tags/build-261217.9' },
    ]) {
      const result = await request(app, 'ingestGitLabWebhook', '/api/webhooks/gitlab/repo_grw_service', {
        ...hook, after: '0'.repeat(40),
      });
      expect(result).toMatchObject({
        processedCount: 0, eventIds: [], affectedRequirements: [], affectedRelease: null, notificationsSent: [],
      });
    }
  });

  it('rejects missing hook fields and invalid commits before persisting a partial batch', async () => {
    const app = await testApp();
    const timeline = () => request(app, 'listWebhookEvents', '/api/businesses/biz_pay/webhook-events');
    const before = await timeline();
    for (const payload of [
      { object_kind: 'pipeline', object_attributes: { status: 'success' } },
      { object_kind: 'merge_request' },
      { object_kind: 'tag_push', ref: 'refs/heads/main' },
      {
        object_kind: 'push', ref: 'refs/heads/feat/PAY-999', before: '0'.repeat(40), after: 'abc12345',
        commits: [{ id: 'abc12345', message: 'PAY-999' }, { id: 'bad', message: 'PAY-999' }],
      },
    ]) {
      const res = await app.inject({ method: 'POST', url: '/api/webhooks/gitlab/repo_pay_api', payload });
      expect(res.statusCode).toBe(400);
      const { error } = ApiErrorEnvelopeSchema.parse(res.json());
      expect(['WEBHOOK_ADAPTER_ERROR', 'VALIDATION_ERROR']).toContain(error.code);
    }
    expect(await timeline()).toEqual(before);
  });
});
