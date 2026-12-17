import { describe, expect, it } from 'vitest';
import { expectError, request, testApp, webhook } from './api';

const git = '/api/webhooks/git';
const repoId = 'repo_pay_api';
const branchName = 'release/1.2.0';
const cut = { eventType: 'branch.created', repoId, branchName, baseBranch: 'develop' } as const;
const tag = { eventType: 'tag.pushed', repoId, targetBranch: branchName, tagName: 'v1.2.0' } as const;

describe('Branch publication ordering and attribution', () => {
  it('matches a stable tag by patch version when delivery hooks omit commit SHAs', async () => {
    const app = await testApp();
    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '250', sourceBranch: 'hotfix/1.1.1-PAY-222', targetBranch: 'main',
    });
    const patchTag = { ...tag, targetBranch: 'main', tagName: 'v1.1.1' };
    const result = await webhook(app, patchTag);
    const replay = await webhook(app, patchTag);
    expect(replay.affectedRelease).toEqual(result.affectedRelease);
    expect(replay.notificationsSent).toEqual([]);
    expect(result.affectedRelease).toMatchObject({
      releaseType: 'HOTFIX', requirements: [{ key: 'PAY-222', repoTrackStatus: 'RELEASED' }],
    });
    const refund = await request(app, 'getRequirement', '/api/requirements/req_pay_102');
    expect(refund.publishedVersions).toEqual([]);
  });

  it('recognizes a stable hotfix commit for a live requirement without releasing develop work', async () => {
    const app = await testApp();
    const commitSha = 'abcde250';
    await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '250', mergeCommitSha: commitSha,
      sourceBranch: 'hotfix/PAY-101-rounding', targetBranch: 'main',
    });
    const live = await request(app, 'getRequirement', '/api/requirements/req_pay_101');
    expect(live.status).toBe('RELEASED');
    const result = await webhook(app, { ...tag, targetBranch: 'main', tagName: 'v1.1.1', commitSha });
    expect(result.affectedRelease!.releaseType).toBe('HOTFIX');
    expect(result.affectedRelease!.requirements.map(item => item.key)).not.toContain('PAY-102');
  });

  it.each([
    { ...cut, branchName: 'release/v1.1.0' },
    { ...tag, tagName: 'v1.1.0' },
  ])('rejects a conflicting version on $eventType and preserves both releases', async (event) => {
    const app = await testApp();
    await webhook(app, cut);
    const list = () => request(app, 'listReleases', `/api/businesses/biz_pay/releases?repoId=${repoId}`);
    const before = await list();
    expect(before).toHaveLength(2);
    await expectError(app, 'POST', git, 409, 'CONFLICT', event);
    expect(await list()).toEqual(before);
  });

  it('drops stale candidates and their MR links if new work is still open at publication', async () => {
    const app = await testApp();
    const candidate = await webhook(app, cut);
    expect(candidate.affectedRelease!.requirements).toMatchObject([{ key: 'PAY-102' }]);
    await webhook(app, {
      eventType: 'mr.opened', repoId, externalMrId: '251', title: 'Rework PAY-102',
      sourceBranch: 'fix/PAY-102', targetBranch: 'develop',
    });
    await webhook(app, tag);
    const release = await request(app, 'getRelease', `/api/releases/${candidate.affectedRelease!.id}`);
    expect(release).toMatchObject({ status: 'PUBLISHED', requirements: [], mergeRequests: [] });
    const refund = await request(app, 'getRequirement', '/api/requirements/req_pay_102');
    expect(refund.tracks.find(track => track.repoId === repoId)).toMatchObject({
      status: 'TESTING', publishedReleaseId: null, candidateVersion: null,
    });
  });

  it('enriches the same release when a tag arrives after the stable merge', async () => {
    const app = await testApp();
    await webhook(app, cut);
    const merged = await webhook(app, {
      eventType: 'mr.merged', repoId, externalMrId: '252', sourceBranch: branchName, targetBranch: 'main',
    });
    const id = merged.affectedRelease!.id;
    const tagged = await webhook(app, tag);
    expect(tagged.affectedRelease).toMatchObject({
      id, status: 'PUBLISHED', mergedToStable: true, tagName: 'v1.2.0', version: 'v1.2.0',
    });
    expect(tagged.notificationsSent.map(item => item.triggerEvent)).not.toContain('RELEASE_PUBLISHED');
    const refund = await request(app, 'getRequirement', '/api/requirements/req_pay_102');
    expect(refund.publishedVersions).toMatchObject([{ releaseId: id, version: 'v1.2.0' }]);
    const business = await request(app, 'getBusiness', '/api/businesses/biz_pay');
    expect(business.repositories.find(repo => repo.id === repoId)!.latestPublishedVersion).toBe('v1.2.0');
  });
});
