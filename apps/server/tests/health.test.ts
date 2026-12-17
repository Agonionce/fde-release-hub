import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

describe('@fde/server baseline health check', () => {
  it('GET /api/health returns contract-compliant success envelope', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
    await app.close();
  });
});
