import { describe, expect, it } from 'vitest';
import {
  BusinessIMConfigSchema, DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG, DEFAULT_TRUNK_WORKFLOW_CONFIG,
} from '@fde/shared';
import { expectError, request, testApp } from './api';

const businesses = '/api/businesses';
const api = { name: 'api', workflowMode: 'BRANCH_RELEASE' };
const web = { name: 'web', workflowMode: 'TRUNK_BASED', platform: 'GITHUB' };

describe('Business onboarding and requirement planning', () => {
  it('onboards independent businesses, honoring mode defaults, custom settings and PATCH', async () => {
    const app = await testApp();
    const retail = await request(app, 'createBusiness', businesses, {
      key: ' rt ', name: ' Retail ', description: ' Checkout ', repositories: [api, web],
    });
    expect(retail).toMatchObject({
      key: 'RT', name: 'Retail', description: 'Checkout', repoCount: 2,
      requirementCount: 0, releasedRequirementCount: 0, rollbackAlertCount: 0,
      imConfig: BusinessIMConfigSchema.parse({}),
      repositories: [
        { ...api, platform: 'GITLAB', workflowConfig: DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG },
        { ...web, workflowConfig: DEFAULT_TRUNK_WORKFLOW_CONFIG },
      ],
    });

    const logistics = await request(app, 'createBusiness', businesses, {
      key: 'LG', name: 'Logistics', imConfig: { targetName: 'Dispatch', enabledEvents: [] },
    });
    expect(logistics.repositories).toEqual([]);
    const workflowConfig = { ...DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG, trunkBranch: 'integration' };
    const added = await request(app, 'addRepository', `${businesses}/${logistics.id}/repositories`, {
      ...api, workflowConfig,
    });
    expect(added).toMatchObject({
      businessId: logistics.id, workflowConfig, needsBackMerge: false,
      lastBackMergedAt: null, latestPublishedVersion: null,
    });
    const updated = await request(app, 'updateBusiness', `${businesses}/${logistics.id}`, {
      name: 'Distribution', description: 'Shipping', imConfig: { targetName: 'Night shift', enabledEvents: [] },
    });
    expect(updated).toMatchObject({
      key: 'LG', name: 'Distribution', description: 'Shipping', repoCount: 1, repositories: [added],
      imConfig: { provider: 'FEISHU', targetName: 'Night shift', enabledEvents: [] },
    });
    expect(await request(app, 'updateBusiness', `${businesses}/${logistics.id}`, {})).toEqual(updated);
    expect(await request(app, 'getBusiness', `${businesses}/${retail.id}`)).toEqual(retail);
    const summaries = await request(app, 'listBusinesses', businesses);
    expect(summaries).toContainEqual(expect.objectContaining({ id: logistics.id, repoCount: 1 }));
    expect(summaries).toContainEqual(expect.objectContaining({ id: retail.id, repoCount: 2 }));
  });

  it('initializes all expected tracks and filters parents without losing sibling tracks', async () => {
    const app = await testApp();
    const team = await request(app, 'createBusiness', businesses, {
      key: 'DS', name: 'Design', repositories: [api, web],
    });
    const url = `${businesses}/${team.id}/requirements`;
    const repoIds = team.repositories.map(repo => repo.id);
    const item = await request(app, 'createRequirement', url, {
      title: '  Export PDF  ', owner: 'Dana', priority: 'P0', expectedRepoIds: repoIds,
    });
    expect(item).toMatchObject({
      key: 'DS-1', title: 'Export PDF', owner: 'Dana', priority: 'P0', status: 'DEVELOPING',
      hasRollbackAlert: false, publishedVersions: [], releaseHistory: [], timeline: [],
    });
    expect(item.tracks.map(track => track.repoId).sort()).toEqual([...repoIds].sort());
    for (const track of item.tracks) {
      expect(track).toMatchObject({
        requirementId: item.id, status: 'DEVELOPING', activeBranch: null, latestMr: null,
        candidateVersion: null, publishedReleaseId: null, publishedVersion: null, rollbackInfo: null,
      });
    }
    expect(await request(app, 'getRequirement', `/api/requirements/${item.id}`)).toEqual(item);
    const planned = await request(app, 'createRequirement', url, { title: 'Export CSV' });
    expect(planned).toMatchObject({
      key: 'DS-2', owner: 'Product Manager', priority: 'P1', tracks: [], status: 'DEVELOPING',
    });
    const matches = await request(app, 'listRequirements',
      `${url}?repoId=${repoIds[0]}&status=DEVELOPING&search=export&onlyAlerts=false`);
    expect(matches).toMatchObject([{ id: item.id, tracks: item.tracks }]);
    expect(await request(app, 'listRequirements', `${url}?search=ds-2`)).toMatchObject([{ id: planned.id }]);
    expect(await request(app, 'listRequirements', `${url}?status=MERGED`)).toEqual([]);
    expect(await request(app, 'listRequirements', `${url}?onlyAlerts=true`)).toEqual([]);
    expect(await request(app, 'getBusiness', `${businesses}/${team.id}`)).toMatchObject({
      requirementCount: 2, rollbackAlertCount: 0, releasedRequirementCount: 0,
    });
  });

  it('allocates sequential keys per business even when creation requests overlap', async () => {
    const app = await testApp();
    const url = `${businesses}/biz_pay/requirements`;
    const custom = await request(app, 'createRequirement', url, { title: 'New milestone', key: 'pay-999' });
    expect(custom.key).toEqual('PAY-999');
    const items = await Promise.all(['A', 'B', 'C'].map(title => request(app, 'createRequirement', url, { title })));
    expect(items.map(item => item.key).sort()).toEqual(['PAY-1000', 'PAY-1001', 'PAY-1002']);
    const other = await request(app, 'createRequirement', `${businesses}/biz_grw/requirements`, { title: 'D' });
    expect(other.key).toBe('GRW-204');
    await request(app, 'createRequirement', url, { title: 'Large ID', key: 'PAY-9007199254740992' });
    const next = await request(app, 'createRequirement', url, { title: 'Successor' });
    expect(next.key).toBe('PAY-9007199254740993');
  });

  it('rejects duplicate keys and repository names and rolls back a failed quick registration', async () => {
    const app = await testApp();
    const broken = { key: 'OPS', name: 'Operations', repositories: [api, api] };
    await expectError(app, 'POST', businesses, 409, 'CONFLICT', broken);
    const team = await request(app, 'createBusiness', businesses, { ...broken, repositories: [api] });
    const url = `${businesses}/${team.id}`;
    await expectError(app, 'POST', businesses, 409, 'CONFLICT', { key: 'ops', name: 'Duplicate' });
    await expectError(app, 'POST', `${url}/repositories`, 409, 'CONFLICT', api);
    await expectError(app, 'POST', `${businesses}/biz_pay/requirements`, 409, 'CONFLICT', {
      key: 'pay-101', title: 'Duplicate',
    });
    expect(await request(app, 'getBusiness', url)).toEqual(team);
  });

  it('rejects invalid keys and repository links without leaving partially created requirements', async () => {
    const app = await testApp();
    const team = `${businesses}/biz_pay`;
    const url = `${team}/requirements`;
    const before = await request(app, 'getBusiness', team);
    const title = 'Invalid registration';
    await expectError(app, 'POST', url, 400, 'VALIDATION_ERROR', { title, key: 'GRW-999' });
    await expectError(app, 'POST', url, 400, 'VALIDATION_ERROR', {
      title, expectedRepoIds: ['repo_pay_api', 'repo_grw_service'],
    });
    await expectError(app, 'POST', url, 400, 'VALIDATION_ERROR', {
      title, expectedRepoIds: ['repo_pay_api', 'repo_pay_api'],
    });
    await expectError(app, 'POST', url, 404, 'NOT_FOUND', { title, expectedRepoIds: ['unknown'] });
    await expectError(app, 'POST', businesses, 400, 'VALIDATION_ERROR', { key: '1!', name: 'Invalid' });
    await expectError(app, 'PATCH', team, 400, 'VALIDATION_ERROR', { name: '  ' });
    await expectError(app, 'POST', `${businesses}/missing/repositories`, 404, 'NOT_FOUND', web);
    await expectError(app, 'POST', `${businesses}/missing/requirements`, 404, 'NOT_FOUND', { title });
    await expectError(app, 'PATCH', `${businesses}/missing`, 404, 'NOT_FOUND', { name: 'Missing' });
    expect(await request(app, 'getBusiness', team)).toEqual(before);
  });
});
