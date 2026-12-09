import { describe, expect, it } from 'vitest';
import request from 'supertest';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import {
  app,
  createProduct,
  createUser,
  login,
  shippingAddress,
} from './helpers.js';

async function buyerWhoPaid(product) {
  const { user } = await createUser();
  await Order.create({
    user: user._id,
    orderItems: [
      {
        name: product.name,
        qty: 1,
        image: product.image,
        price: product.price,
        product: product._id,
      },
    ],
    shippingAddress,
    paymentMethod: 'PayPal',
    itemsPrice: product.price,
    taxPrice: 0,
    shippingPrice: 0,
    totalPrice: product.price,
    isPaid: true,
    paidAt: new Date(),
  });
  return login(user);
}

describe('product search', () => {
  it('treats the keyword literally (no regex injection / ReDoS)', async () => {
    await createProduct({ name: 'Board (65%)' });
    await createProduct({ name: 'Other' });
    const literal = await request(app)
      .get('/api/products')
      .query({ keyword: '(65%)' });
    expect(literal.status).toBe(200);
    expect(literal.body.products.map((p) => p.name)).toEqual(['Board (65%)']);

    const started = Date.now();
    const evil = await request(app)
      .get('/api/products')
      .query({ keyword: '(a+)+$' });
    expect(evil.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('rejects object injection and overlong keywords', async () => {
    expect(
      (await request(app).get('/api/products?keyword[$ne]=x')).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/products')
          .query({ keyword: 'x'.repeat(65) })
      ).status
    ).toBe(400);
  });

  it('always paginates', async () => {
    for (let i = 0; i < 14; i++) await createProduct({ name: `P${i}` });
    const res = await request(app).get('/api/products');
    expect(res.body.products.length).toBe(12);
    expect(res.body.pages).toBe(2);
    expect(res.body.products[0]).not.toHaveProperty('reviews');
  });
});

describe('product admin', () => {
  it('validates updates', async () => {
    const product = await createProduct();
    const agent = await login((await createUser({ isAdmin: true })).user);
    for (const body of [
      { price: -1 },
      { price: 'abc' },
      { countInStock: 1.5 },
      { image: 'javascript:alert(1)' },
    ]) {
      const res = await agent.put(`/api/products/${product._id}`).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    const ok = await agent
      .put(`/api/products/${product._id}`)
      .send({ price: 19.99, countInStock: 3 });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      price: 19.99,
      countInStock: 3,
      name: product.name,
    });
  });

  it('blocks non-admins with 403', async () => {
    const product = await createProduct();
    const agent = await login((await createUser()).user);
    expect((await agent.post('/api/products')).status).toBe(403);
    expect(
      (await agent.put(`/api/products/${product._id}`).send({ price: 1 }))
        .status
    ).toBe(403);
    expect((await agent.delete(`/api/products/${product._id}`)).status).toBe(
      403
    );
  });
});

describe('reviews', () => {
  it('only buyers can review', async () => {
    const product = await createProduct();
    const agent = await login((await createUser()).user);
    const res = await agent
      .post(`/api/products/${product._id}/reviews`)
      .send({ rating: 5, comment: 'nice' });
    expect(res.status).toBe(403);
  });

  it('validates rating and allows one review per user, recomputing the average', async () => {
    const product = await createProduct();
    const agent = await buyerWhoPaid(product);
    expect(
      (
        await agent
          .post(`/api/products/${product._id}/reviews`)
          .send({ rating: 9, comment: 'x' })
      ).status
    ).toBe(400);

    const [a, b] = await Promise.all([
      agent
        .post(`/api/products/${product._id}/reviews`)
        .send({ rating: 4, comment: 'good' }),
      agent
        .post(`/api/products/${product._id}/reviews`)
        .send({ rating: 4, comment: 'good' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);

    const other = await buyerWhoPaid(product);
    await other
      .post(`/api/products/${product._id}/reviews`)
      .send({ rating: 1, comment: 'meh' });
    const fresh = await Product.findById(product._id);
    expect(fresh.numReviews).toBe(2);
    expect(fresh.rating).toBe(2.5);
  });
});

describe('generic error handling', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/users/auth')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
  });
});
