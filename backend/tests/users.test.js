import { describe, expect, it } from 'vitest';
import request from 'supertest';
import User from '../models/userModel.js';
import { app, createUser, login } from './helpers.js';

describe('auth & users', () => {
  it('registers with a normalised email and never returns the password', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({
        name: 'Ada',
        email: '  Ada@Example.COM ',
        password: 'Lovelace1',
      });
    expect(res.status).toBe(201);
    expect(res.body.email).toBe('ada@example.com');
    expect(res.body).not.toHaveProperty('password');
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);

    const dup = await request(app)
      .post('/api/users')
      .send({ name: 'Ada 2', email: 'ADA@example.com', password: 'Lovelace1' });
    expect(dup.status).toBe(409);
  });

  it('enforces password rules', async () => {
    for (const password of [
      'short1',
      'allletters',
      '12345678',
      'x'.repeat(80) + '1',
    ]) {
      const res = await request(app)
        .post('/api/users')
        .send({ name: 'P', email: `p${password.length}@t.dev`, password });
      expect(res.status, password).toBe(400);
    }
  });

  it('logs in case-insensitively and rejects bad credentials with 401', async () => {
    const { user, password } = await createUser({ email: 'mixed@test.dev' });
    const ok = await request(app)
      .post('/api/users/auth')
      .send({ email: 'MIXED@test.dev', password });
    expect(ok.status).toBe(200);
    const bad = await request(app)
      .post('/api/users/auth')
      .send({ email: user.email, password: 'nope' });
    expect(bad.status).toBe(401);
    const ghost = await request(app)
      .post('/api/users/auth')
      .send({ email: 'ghost@test.dev', password: 'nope' });
    expect(ghost.status).toBe(401);
    expect(ghost.body.message).toBe(bad.body.message);
  });

  it('keeps the password valid after a profile update (no double hashing)', async () => {
    const { user, password } = await createUser();
    const agent = await login(user, password);
    const upd = await agent.put('/api/users/profile').send({ name: 'Renamed' });
    expect(upd.status).toBe(200);
    expect(upd.body.name).toBe('Renamed');
    await login(user, password); // throws if the hash was re-hashed
  });

  it('rejects requests whose user was deleted', async () => {
    const { user, password } = await createUser();
    const agent = await login(user, password);
    await User.deleteOne({ _id: user._id });
    expect((await agent.get('/api/users/profile')).status).toBe(401);
  });

  it('rejects tampered tokens', async () => {
    const res = await request(app)
      .get('/api/users/profile')
      .set('Cookie', 'jwt=abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('clears the cookie on logout with matching flags', async () => {
    const res = await request(app).post('/api/users/logout');
    expect(res.headers['set-cookie'][0]).toMatch(/jwt=;/);
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
  });
});

describe('admin user management', () => {
  it('blocks non-admins from admin routes with 403', async () => {
    const { user } = await createUser();
    const agent = await login(user);
    const target = (await createUser()).user;
    expect((await agent.get('/api/users')).status).toBe(403);
    expect((await agent.get(`/api/users/${target._id}`)).status).toBe(403);
    expect(
      (await agent.put(`/api/users/${target._id}`).send({ isAdmin: true }))
        .status
    ).toBe(403);
    expect((await agent.delete(`/api/users/${target._id}`)).status).toBe(403);
  });

  it('never leaks password hashes in the user list', async () => {
    const { user } = await createUser({ isAdmin: true });
    await createUser();
    const res = await (await login(user)).get('/api/users');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
    for (const u of res.body) expect(u).not.toHaveProperty('password');
  });

  it('admin cannot delete or demote themselves', async () => {
    const { user } = await createUser({ isAdmin: true });
    const agent = await login(user);
    expect((await agent.delete(`/api/users/${user._id}`)).status).toBe(400);
    expect(
      (await agent.put(`/api/users/${user._id}`).send({ isAdmin: false }))
        .status
    ).toBe(400);
  });

  it('admin can delete a regular user but not another admin', async () => {
    const { user } = await createUser({ isAdmin: true });
    const agent = await login(user);
    const regular = (await createUser()).user;
    const otherAdmin = (await createUser({ isAdmin: true })).user;
    expect((await agent.delete(`/api/users/${regular._id}`)).status).toBe(200);
    expect((await agent.delete(`/api/users/${otherAdmin._id}`)).status).toBe(
      400
    );
  });
});
