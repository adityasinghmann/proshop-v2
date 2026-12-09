import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import { paypalClient } from '../services/paypal.js';
import {
  app,
  createProduct,
  createUser,
  login,
  orderBody,
  paypalCompleted,
} from './helpers.js';

async function setupBuyer() {
  const { user } = await createUser();
  return { user, agent: await login(user) };
}

async function placeOrder(agent, product, qty = 1, method = 'PayPal') {
  const res = await agent
    .post('/api/orders')
    .send(orderBody(product, qty, method));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

function stubPayPal({ order, value, currency = 'USD', id = 'PP-1' }) {
  vi.spyOn(paypalClient, 'createOrder').mockResolvedValue({
    id,
    status: 'CREATED',
  });
  vi.spyOn(paypalClient, 'getOrder').mockResolvedValue({
    id,
    status: 'APPROVED',
  });
  vi.spyOn(paypalClient, 'captureOrder').mockResolvedValue(
    paypalCompleted({
      id,
      orderId: order._id,
      value: value ?? order.totalPrice.toFixed(2),
      currency,
    })
  );
  return vi
    .spyOn(paypalClient, 'refundCapture')
    .mockResolvedValue({ status: 'COMPLETED' });
}

async function payFlow(agent, order) {
  const created = await agent.post(`/api/orders/${order._id}/paypal`);
  expect(created.status).toBe(201);
  return agent
    .put(`/api/orders/${order._id}/pay`)
    .send({ paypalOrderId: created.body.id });
}

describe('POST /api/orders', () => {
  it('ignores tampered client prices, names and images', async () => {
    const product = await createProduct({ price: 49.99, name: 'Real Name' });
    const { agent } = await setupBuyer();
    const res = await agent.post('/api/orders').send({
      ...orderBody(product, 2),
      orderItems: [
        {
          _id: String(product._id),
          qty: 2,
          price: 0.01,
          name: 'HACK',
          image: 'evil',
        },
      ],
      totalPrice: 0.01,
      itemsPrice: 0.01,
    });
    expect(res.status).toBe(201);
    expect(res.body.orderItems[0]).toMatchObject({
      price: 49.99,
      name: 'Real Name',
      image: product.image,
    });
    // 99.98 items + 10 shipping (<= 100) + 15% tax 15.00 = 124.98
    expect(res.body).toMatchObject({
      itemsPrice: 99.98,
      shippingPrice: 10,
      taxPrice: 15,
      totalPrice: 124.98,
    });
  });

  it('returns 400 for unknown or malformed product ids', async () => {
    const { agent } = await setupBuyer();
    const unknown = await agent.post('/api/orders').send({
      ...orderBody({ _id: '64b7f8a2c2a4b1e3d4f5a6b7' }),
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.message).toMatch(/unknown product/i);

    const malformed = await agent
      .post('/api/orders')
      .send(orderBody({ _id: 'not-an-id' }));
    expect(malformed.status).toBe(400);
  });

  it('returns 400 (not 500) for missing items and bad quantities', async () => {
    const product = await createProduct();
    const { agent } = await setupBuyer();
    for (const body of [
      {
        shippingAddress: orderBody(product).shippingAddress,
        paymentMethod: 'PayPal',
      },
      { ...orderBody(product), orderItems: [] },
      orderBody(product, 0),
      orderBody(product, -3),
      orderBody(product, 1.5),
      { ...orderBody(product), paymentMethod: 'Bitcoin' },
    ]) {
      const res = await agent.post('/api/orders').send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it('reserves stock and returns 409 when stock is insufficient', async () => {
    const product = await createProduct({ countInStock: 2 });
    const { agent } = await setupBuyer();
    await placeOrder(agent, product, 2);
    expect((await Product.findById(product._id)).countInStock).toBe(0);

    const res = await agent.post('/api/orders').send(orderBody(product, 1));
    expect(res.status).toBe(409);
  });

  it('never lets stock go negative under concurrent orders', async () => {
    const product = await createProduct({ countInStock: 5 });
    const buyers = await Promise.all(Array.from({ length: 8 }, setupBuyer));
    const results = await Promise.all(
      buyers.map(({ agent }) =>
        agent.post('/api/orders').send(orderBody(product, 1))
      )
    );
    const created = results.filter((r) => r.status === 201).length;
    expect(created).toBe(5);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect((await Product.findById(product._id)).countInStock).toBe(0);
  });

  it('rolls back earlier lines when a later line is out of stock', async () => {
    const a = await createProduct({ countInStock: 5 });
    const b = await createProduct({ countInStock: 0, name: 'Sold out' });
    const { agent } = await setupBuyer();
    const res = await agent.post('/api/orders').send({
      ...orderBody(a),
      orderItems: [
        { _id: String(a._id), qty: 2 },
        { _id: String(b._id), qty: 1 },
      ],
    });
    expect(res.status).toBe(409);
    expect((await Product.findById(a._id)).countInStock).toBe(5);
  });
});

describe('order ownership (IDOR)', () => {
  it("user A cannot read user B's order", async () => {
    const product = await createProduct();
    const b = await setupBuyer();
    const order = await placeOrder(b.agent, product);
    const a = await setupBuyer();
    const res = await a.agent.get(`/api/orders/${order._id}`);
    expect(res.status).toBe(404);
    expect((await b.agent.get(`/api/orders/${order._id}`)).status).toBe(200);
  });

  it("user A cannot pay user B's order", async () => {
    const product = await createProduct();
    const b = await setupBuyer();
    const order = await placeOrder(b.agent, product);
    const a = await setupBuyer();
    stubPayPal({ order });
    const create = await a.agent.post(`/api/orders/${order._id}/paypal`);
    expect(create.status).toBe(404);
    const pay = await a.agent
      .put(`/api/orders/${order._id}/pay`)
      .send({ paypalOrderId: 'PP-1' });
    expect(pay.status).toBe(404);
    expect((await Order.findById(order._id)).isPaid).toBe(false);
  });

  it('admin can read any order', async () => {
    const product = await createProduct();
    const b = await setupBuyer();
    const order = await placeOrder(b.agent, product);
    const { user } = await createUser({ isAdmin: true });
    const adminAgent = await login(user);
    expect((await adminAgent.get(`/api/orders/${order._id}`)).status).toBe(200);
  });

  it('paginates my orders and only returns my own', async () => {
    const product = await createProduct({ countInStock: 50 });
    const me = await setupBuyer();
    const other = await setupBuyer();
    for (let i = 0; i < 3; i++) await placeOrder(me.agent, product);
    await placeOrder(other.agent, product);
    const res = await me.agent.get('/api/orders/mine?limit=2&page=2');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 2, pages: 2, total: 3 });
    expect(res.body.orders).toHaveLength(1);
  });
});

describe('PayPal payment', () => {
  it('marks the order paid when the captured amount matches', async () => {
    const product = await createProduct({ price: 20 });
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    stubPayPal({ order });
    const res = await payFlow(agent, order);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.isPaid).toBe(true);
    expect(res.body.paymentResult).toMatchObject({
      id: 'PP-1',
      captureId: 'CAP-PP-1',
    });
    expect(paypalClient.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: order.totalPrice.toFixed(2),
        currency: 'USD',
      })
    );
  });

  it('accepts "10.5"-style amounts that are numerically equal', async () => {
    const product = await createProduct({ price: 1 }); // total = 1 + 10 + 0.15 = 11.15
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    stubPayPal({ order, value: '11.150' });
    expect((await payFlow(agent, order)).status).toBe(200);
  });

  it('rejects the wrong amount and refunds the capture', async () => {
    const product = await createProduct({ price: 20 });
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    const refund = stubPayPal({ order, value: '1.00' });
    const res = await payFlow(agent, order);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/amount/);
    expect(refund).toHaveBeenCalledOnce();
    expect((await Order.findById(order._id)).isPaid).toBe(false);
  });

  it('rejects the wrong currency', async () => {
    const product = await createProduct({ price: 20 });
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    stubPayPal({ order, currency: 'EUR' });
    const res = await payFlow(agent, order);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/currency/);
  });

  it('rejects a reused PayPal transaction', async () => {
    const product = await createProduct({ price: 20 });
    const { agent } = await setupBuyer();
    const first = await placeOrder(agent, product);
    const second = await placeOrder(agent, product);
    stubPayPal({ order: first, id: 'PP-REUSED' });
    expect((await payFlow(agent, first)).status).toBe(200);

    // Replaying the same PayPal order id against another order.
    const replay = await agent
      .put(`/api/orders/${second._id}/pay`)
      .send({ paypalOrderId: 'PP-REUSED' });
    expect(replay.status).toBe(400);

    // Even if an attacker managed to bind the id, the DB unique index wins.
    await Order.updateOne(
      { _id: second._id },
      { paypalOrderId: 'PP-REUSED-2' }
    );
    await Order.updateOne({ _id: first._id }, { paypalOrderId: 'PP-OTHER' });
    await Order.updateOne({ _id: second._id }, { paypalOrderId: 'PP-REUSED' });
    const bound = await agent
      .put(`/api/orders/${second._id}/pay`)
      .send({ paypalOrderId: 'PP-REUSED' });
    expect(bound.status).toBe(409);
    expect((await Order.findById(second._id)).isPaid).toBe(false);
  });

  it('rejects paying an already paid order', async () => {
    const product = await createProduct({ price: 20 });
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    stubPayPal({ order });
    expect((await payFlow(agent, order)).status).toBe(200);
    const again = await agent
      .put(`/api/orders/${order._id}/pay`)
      .send({ paypalOrderId: 'PP-1' });
    expect(again.status).toBe(409);
  });

  it('rejects an uncompleted PayPal payment', async () => {
    const product = await createProduct();
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    stubPayPal({ order });
    paypalClient.getOrder.mockResolvedValue({ id: 'PP-1', status: 'CREATED' });
    const res = await payFlow(agent, order);
    expect(res.status).toBe(400);
    expect(paypalClient.captureOrder).not.toHaveBeenCalled();
  });
});

describe('delivery & admin routes', () => {
  it('blocks non-admins from admin order routes with 403', async () => {
    const product = await createProduct();
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    expect((await agent.get('/api/orders')).status).toBe(403);
    expect((await agent.put(`/api/orders/${order._id}/deliver`)).status).toBe(
      403
    );
    expect((await request(app).get('/api/orders')).status).toBe(401);
  });

  it('requires payment before delivery for PayPal orders', async () => {
    const product = await createProduct();
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product);
    const adminAgent = await login((await createUser({ isAdmin: true })).user);
    const res = await adminAgent.put(`/api/orders/${order._id}/deliver`);
    expect(res.status).toBe(409);
  });

  it('cash-on-delivery orders become paid when delivered', async () => {
    const product = await createProduct();
    const { agent } = await setupBuyer();
    const order = await placeOrder(agent, product, 1, 'CashOnDelivery');
    const adminAgent = await login((await createUser({ isAdmin: true })).user);
    const res = await adminAgent.put(`/api/orders/${order._id}/deliver`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isDelivered: true, isPaid: true });
    expect(
      (await adminAgent.put(`/api/orders/${order._id}/deliver`)).status
    ).toBe(409);
  });

  it('admin order list is paginated', async () => {
    const product = await createProduct({ countInStock: 50 });
    const { agent } = await setupBuyer();
    for (let i = 0; i < 3; i++) await placeOrder(agent, product);
    const adminAgent = await login((await createUser({ isAdmin: true })).user);
    const res = await adminAgent.get('/api/orders?limit=2');
    expect(res.body).toMatchObject({ page: 1, pages: 2, total: 3 });
    expect(res.body.orders[0].user).toHaveProperty('name');
  });

  it('returns 400 for malformed order ids', async () => {
    const { agent } = await setupBuyer();
    expect((await agent.get('/api/orders/aaaaaaaaaaaa')).status).toBe(400);
  });
});
