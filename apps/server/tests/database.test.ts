import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  BusinessSummarySchema, DEMO_BUSINESSES, DEMO_NOTIFICATIONS, DEMO_RELEASES,
  DEMO_REQUIREMENTS, DEMO_WEBHOOK_TIMELINE, ReleaseSummarySchema, RequirementSummarySchema,
} from '@fde/shared';
import type { FastifyInstance } from 'fastify';
import { describe, expect, it, onTestFinished } from 'vitest';
import { buildApp } from '../src/app';
import { expectError, request, testApp } from './api';

const summaries = BusinessSummarySchema.array().parse(DEMO_BUSINESSES);
const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

async function expectDemoData(app: FastifyInstance) {
  expect(await request(app, 'listBusinesses', '/api/businesses')).toEqual(summaries);
  for (const business of DEMO_BUSINESSES) {
    const path = `/api/businesses/${business.id}`;
    const belongs = (row: { businessId: string }) => row.businessId === business.id;
    expect(await request(app, 'getBusiness', path)).toEqual(business);
    const requirements = await request(app, 'listRequirements', `${path}/requirements`);
    expect(requirements.sort(byId)).toEqual(
      RequirementSummarySchema.array().parse(DEMO_REQUIREMENTS.filter(belongs)).sort(byId)
    );
    const releases = await request(app, 'listReleases', `${path}/releases`);
    expect(releases.sort(byId)).toEqual(
      ReleaseSummarySchema.array().parse(DEMO_RELEASES.filter(belongs)).sort(byId)
    );
    expect(await request(app, 'listNotifications', `${path}/notifications`))
      .toEqual(DEMO_NOTIFICATIONS.filter(belongs));
    expect(await request(app, 'listWebhookEvents', `${path}/webhook-events`))
      .toEqual(DEMO_WEBHOOK_TIMELINE.filter(belongs));
  }
}

describe('SQLite database lifecycle', () => {
  it('isolates concurrently open in-memory applications', async () => {
    const first = await testApp();
    const second = await testApp();
    const input = { key: 'OPS', name: 'Operations' };
    const original = await request(first, 'createBusiness', '/api/businesses', input);
    await expectError(second, 'GET', `/api/businesses/${original.id}`, 404, 'NOT_FOUND');
    await request(second, 'createBusiness', '/api/businesses', input);
    await request(second, 'resetDemoData', '/api/simulator/reset');
    expect(await request(first, 'getBusiness', `/api/businesses/${original.id}`)).toEqual(original);
  });

  it('resets modified demo data, generated releases, dependencies and audit records repeatedly', async () => {
    const app = await testApp();
    await expectDemoData(app);
    const custom = await request(app, 'createBusiness', '/api/businesses', {
      key: 'OPS', name: 'Operations', repositories: [{ name: 'ops', workflowMode: 'TRUNK_BASED' }],
    });
    const work = await request(app, 'createRequirement', `/api/businesses/${custom.id}/requirements`, {
      title: 'Restart', expectedRepoIds: [custom.repositories[0]!.id],
    });
    await request(app, 'updateBusiness', '/api/businesses/biz_pay', { name: 'Edited demo' });
    await request(app, 'rollbackRelease', '/api/releases/rel_pay_api_110/rollback', { reason: 'Revert' });
    const release = await request(app, 'ingestNormalizedWebhook', '/api/webhooks/git', {
      eventType: 'tag.pushed', repoId: 'repo_grw_service', tagName: 'build-261217.8',
    });
    expect(release.notificationsSent.length).toBeGreaterThan(0);
    for (let i = 0; i < 2; i++) {
      const reset = await request(app, 'resetDemoData', '/api/simulator/reset');
      expect(reset.businesses).toEqual(summaries);
      await expectDemoData(app);
    }
    await expectError(app, 'GET', `/api/businesses/${custom.id}`, 404, 'NOT_FOUND');
    await expectError(app, 'GET', `/api/requirements/${work.id}`, 404, 'NOT_FOUND');
    await expectError(app, 'GET', `/api/releases/${release.affectedRelease!.id}`, 404, 'NOT_FOUND');
  });

  it('creates missing directories and preserves custom and edited seed data on file reopen', async () => {
    const data = fileURLToPath(new URL('../data/', import.meta.url));
    await mkdir(data, { recursive: true });
    const dir = await mkdtemp(join(data, 'test-'));
    onTestFinished(() => rm(dir, { recursive: true }));
    const databaseUrl = pathToFileURL(join(dir, 'nested', 'fde.sqlite')).href;
    async function firstBoot() {
      // defensive-ok: close the first app before reopening its SQLite file.
      await using app = await buildApp({ databaseUrl });
      await expectDemoData(app);
      const edited = await request(app, 'updateBusiness', '/api/businesses/biz_pay', { name: 'Edited demo' });
      const custom = await request(app, 'createBusiness', '/api/businesses', { key: 'OPS', name: 'Operations' });
      return { edited, custom };
    }
    const { edited, custom } = await firstBoot();
    // defensive-ok: close the reopened app before the temporary directory is removed.
    await using reopened = await buildApp({ databaseUrl });
    expect(await request(reopened, 'getBusiness', '/api/businesses/biz_pay')).toEqual(edited);
    expect(await request(reopened, 'getBusiness', `/api/businesses/${custom.id}`)).toEqual(custom);
    expect(await request(reopened, 'listBusinesses', '/api/businesses')).toHaveLength(summaries.length + 1);
  });
});
