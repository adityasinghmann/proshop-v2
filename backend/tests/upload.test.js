import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import config from '../config/env.js';
import { app, createUser, login } from './helpers.js';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);

describe('POST /api/upload', () => {
  it('requires an admin', async () => {
    expect(
      (await request(app).post('/api/upload').attach('image', PNG, 'a.png'))
        .status
    ).toBe(401);
    const agent = await login((await createUser()).user);
    expect(
      (await agent.post('/api/upload').attach('image', PNG, 'a.png')).status
    ).toBe(403);
  });

  it('stores real images under a server-generated name', async () => {
    const agent = await login((await createUser({ isAdmin: true })).user);
    const res = await agent
      .post('/api/upload')
      .attach('image', PNG, '../../etc/passwd.png');
    expect(res.status).toBe(201);
    expect(res.body.image).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/);
    await fs.unlink(
      path.join(config.uploads.dir, path.basename(res.body.image))
    );
  });

  it('rejects non-images even with an image extension and mime type', async () => {
    const agent = await login((await createUser({ isAdmin: true })).user);
    const res = await agent
      .post('/api/upload')
      .attach('image', Buffer.from('<script>alert(1)</script>'), {
        filename: 'x.png',
        contentType: 'image/png',
      });
    expect(res.status).toBe(400);
  });

  it('rejects files over the size limit with 413', async () => {
    const agent = await login((await createUser({ isAdmin: true })).user);
    const big = Buffer.concat([PNG, Buffer.alloc(config.uploads.maxBytes)]);
    const res = await agent.post('/api/upload').attach('image', big, 'big.png');
    expect(res.status).toBe(413);
  });
});
