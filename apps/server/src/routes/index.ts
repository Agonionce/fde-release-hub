import { API_CONTRACT as api, DEMO_PLAYBOOKS } from '@fde/shared';
import type { FastifyInstance } from 'fastify';
import { GitLabWebhookAdapter, NormalizedWebhookAdapter } from '../adapters/git';
import type { Connection } from '../db/connection';
import { resetDemo } from '../db/demo';
import { nowIso, ok } from '../lib/http';
import { addRepository, createBusiness, createRequirement, updateBusiness } from '../services/onboarding';
import {
  getBusiness, getRelease, getRequirement, listBusinesses, listEvents, listNotifications,
  listReleases, listRequirements,
} from '../services/queries';
import { rollback } from '../services/releases';
import { ingest } from '../services/webhooks';

type BusinessRoute = { Params: { businessId: string } };
type ReleaseRoute = { Params: { releaseId: string } };

export function registerRoutes(app: FastifyInstance, { read, write }: Connection) {
  const normalized = new NormalizedWebhookAdapter();
  const gitlab = new GitLabWebhookAdapter();

  app.get(api.health.path, async () => ok(api.health.response.parse({
    status: 'ok', service: '@fde/server', timestamp: nowIso(),
  })));

  app.get(api.listBusinesses.path, async () => ok(await read(listBusinesses)));

  app.post(api.createBusiness.path, async ({ body }, reply) => {
    const input = api.createBusiness.body.parse(body);
    const result = await write(db => createBusiness(db, input));
    return reply.status(201).send(ok(result));
  });

  app.get<BusinessRoute>(api.getBusiness.path, async ({ params }) =>
    ok(await read(db => getBusiness(db, params.businessId))));

  app.patch<BusinessRoute>(api.updateBusiness.path, async ({ params, body }) => {
    const input = api.updateBusiness.body.parse(body);
    return ok(await write(db => updateBusiness(db, params.businessId, input)));
  });

  app.post<BusinessRoute>(api.addRepository.path, async ({ params, body }, reply) => {
    const input = api.addRepository.body.parse(body);
    const result = await write(db => addRepository(db, params.businessId, input));
    return reply.status(201).send(ok(result));
  });

  app.get<BusinessRoute & { Querystring: { onlyAlerts?: string } }>(
    api.listRequirements.path, async ({ params, query }) => {
      // defensive-ok: z.coerce.boolean treats the HTTP string "false" as true
      const input = api.listRequirements.query.parse(query.onlyAlerts === 'false'
        ? { ...query, onlyAlerts: false } : query);
      return ok(await read(db => listRequirements(db, params.businessId, input)));
    }
  );

  app.post<BusinessRoute>(api.createRequirement.path, async ({ params, body }, reply) => {
    const input = api.createRequirement.body.parse(body);
    const result = await write(db => createRequirement(db, params.businessId, input));
    return reply.status(201).send(ok(result));
  });

  app.get<{ Params: { requirementId: string } }>(api.getRequirement.path, async ({ params }) =>
    ok(await read(db => getRequirement(db, params.requirementId))));

  app.get<BusinessRoute>(api.listReleases.path, async ({ params, query }) => {
    const input = api.listReleases.query.parse(query);
    return ok(await read(db => listReleases(db, params.businessId, input)));
  });

  app.get<ReleaseRoute>(api.getRelease.path, async ({ params }) =>
    ok(await read(db => getRelease(db, params.releaseId))));

  app.post<ReleaseRoute>(api.rollbackRelease.path, async ({ params, body }) => {
    const input = api.rollbackRelease.body.parse(body);
    return ok(await write(db => rollback(db, params.releaseId, input)));
  });

  app.post(api.ingestNormalizedWebhook.path, async ({ body }) => {
    const batch = normalized.normalize(undefined, body);
    return ok(await write(db => ingest(db, batch[0].repoId, batch)));
  });

  app.post<{ Params: { repoId: string } }>(api.ingestGitLabWebhook.path, async ({ params, body }) => {
    const batch = gitlab.normalize(params.repoId, body);
    return ok(await write(db => ingest(db, params.repoId, batch)));
  });

  app.get<BusinessRoute>(api.listWebhookEvents.path, async ({ params }) =>
    ok(await read(db => listEvents(db, params.businessId))));

  app.get<BusinessRoute>(api.listNotifications.path, async ({ params }) =>
    ok(await read(db => listNotifications(db, params.businessId))));

  app.get(api.listPlaybooks.path, async () => ok(DEMO_PLAYBOOKS));

  app.post(api.resetDemoData.path, async () => ok(await write(async db => {
    await resetDemo(db);
    return { resetAt: nowIso(), businesses: await listBusinesses(db) };
  })));
}
