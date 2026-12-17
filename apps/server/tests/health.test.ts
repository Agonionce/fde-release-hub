import { expect, it } from 'vitest';
import { request, testApp } from './api';

it('GET /api/health returns the server identity and timestamp', async () => {
  const app = await testApp();
  const health = await request(app, 'health', '/api/health');
  expect(health).toMatchObject({ status: 'ok', service: '@fde/server' });
  expect(new Date(health.timestamp).toISOString()).toBe(health.timestamp);
});
