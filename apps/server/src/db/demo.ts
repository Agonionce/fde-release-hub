import {
  DEMO_BUSINESSES, DEMO_NOTIFICATIONS, DEMO_RELEASES, DEMO_REQUIREMENTS, DEMO_WEBHOOK_TIMELINE,
} from '@fde/shared';
import type { DB } from './connection';
import {
  branches, businesses, events, mergeRequests, notifications, releases, releaseMrs,
  releaseTracks, repositories, requirements, trackBranches, trackMrs, tracks,
} from './schema';

/** Seed once per database. Restarting must preserve changes to demo entities too. */
export async function seedDemo(db: DB) {
  if (await db.$count(businesses)) return;
  await db.insert(businesses).values(DEMO_BUSINESSES);
  await db.insert(repositories).values(DEMO_BUSINESSES.flatMap(b => b.repositories));
  await db.insert(requirements).values(DEMO_REQUIREMENTS);
  await db.insert(releases).values(DEMO_RELEASES);

  for (const requirement of DEMO_REQUIREMENTS) {
    for (const { latestMr, ...track } of requirement.tracks) {
      if (latestMr) await db.insert(mergeRequests).values(latestMr);
      await db.insert(tracks).values({ ...track, latestMrId: latestMr && latestMr.id });
      if (latestMr) await db.insert(trackMrs).values({ trackId: track.id, mrId: latestMr.id });
      for (const branch of requirement.branches.filter(b => b.repoId === track.repoId)) {
        await db.insert(branches).values(branch);
        await db.insert(trackBranches).values({ trackId: track.id, branchId: branch.id });
      }
    }
  }

  for (const release of DEMO_RELEASES) {
    for (const item of release.requirements) {
      const requirement = DEMO_REQUIREMENTS.find(r => r.id === item.requirementId)!;
      const track = requirement.tracks.find(t => t.repoId === release.repoId)!;
      await db.insert(releaseTracks).values({
        releaseId: release.id, trackId: track.id,
        mergeRequestTitle: item.mergeRequestTitle, sourceBranch: item.sourceBranch,
      });
      if (track.latestMr) {
        await db.insert(releaseMrs).values({ releaseId: release.id, mrId: track.latestMr.id });
      }
    }
  }
  await db.insert(notifications).values(DEMO_NOTIFICATIONS);
  await db.insert(events).values(DEMO_WEBHOOK_TIMELINE);
}

export async function resetDemo(db: DB) {
  await db.delete(businesses);
  await seedDemo(db);
}
