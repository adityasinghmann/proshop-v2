import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

describe('login rate limiting', () => {
  it('blocks repeated failed logins for the same email with 429', async () => {
    vi.resetModules();
    process.env.RATE_LIMIT_ENABLED = 'true';
    const { createApp } = await import('../app.js');
    const app = createApp();
    let last;
    for (let i = 0; i < 11; i++) {
      last = await request(app)
        .post('/api/users/auth')
        .send({ email: 'victim@test.dev', password: 'wrong' });
    }
    expect(last.status).toBe(429);
    process.env.RATE_LIMIT_ENABLED = 'false';
  });
});
