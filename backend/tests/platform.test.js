import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';
import { cloudinaryPublicId } from '../services/storage.js';
import { calcPrices } from '../utils/calcPrices.js';

describe('platform', () => {
  it('exposes liveness and readiness probes', async () => {
    const live = await request(app).get('/api/health');
    expect(live.status).toBe(200);
    expect(live.body).toMatchObject({ status: 'ok', db: 'connected' });
    const ready = await request(app).get('/api/ready');
    expect(ready.status).toBe(200);
  });

  it('sets security headers and a request id', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['content-security-policy']).toContain(
      "default-src 'self'"
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,}$/);
  });

  it('propagates a valid incoming request id into error bodies', async () => {
    const res = await request(app)
      .get('/api/nope')
      .set('X-Request-Id', 'abc12345-test');
    expect(res.headers['x-request-id']).toBe('abc12345-test');
    expect(res.body.requestId).toBe('abc12345-test');
  });

  it('strips mongo operators from bodies', async () => {
    const res = await request(app)
      .post('/api/users/auth')
      .send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });
});

describe('calcPrices', () => {
  it('computes in cents without float drift', () => {
    const r = calcPrices([
      { price: 0.1, qty: 3 },
      { price: 0.2, qty: 1 },
    ]);
    expect(r).toMatchObject({
      itemsPrice: 0.5,
      shippingPrice: 10,
      taxPrice: 0.08,
      totalPrice: 10.58,
      totalCents: 1058,
    });
  });

  it('gives free shipping above the threshold', () => {
    expect(calcPrices([{ price: 100.01, qty: 1 }]).shippingPrice).toBe(0);
    expect(calcPrices([{ price: 100, qty: 1 }]).shippingPrice).toBe(10);
  });
});

describe('cloudinaryPublicId', () => {
  it('only matches images inside our folder', () => {
    expect(
      cloudinaryPublicId(
        'https://res.cloudinary.com/demo/image/upload/v1712/kartel/abc-123.png'
      )
    ).toBe('kartel/abc-123');
    expect(
      cloudinaryPublicId(
        'https://res.cloudinary.com/demo/image/upload/other/abc.png'
      )
    ).toBeNull();
    expect(cloudinaryPublicId('/images/x.svg')).toBeNull();
  });
});
