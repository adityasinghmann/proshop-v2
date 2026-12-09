import { describe, expect, it, vi } from 'vitest';
import Order from '../models/orderModel.js';
import OrderEvent from '../models/orderEventModel.js';
import Product from '../models/productModel.js';
import { paypalClient } from '../services/paypal.js';
import { transition, nextStatuses } from '../services/orderStateMachine.js';
import { expireReservations } from '../controllers/orderController.js';
import {
  createProduct,
  createUser,
  login,
  orderBody,
  paypalCompleted,
} from './helpers.js';

async function buyer() {
  const { user } = await createUser();
  return { user, agent: await login(user) };
}
const adminAgent = async () =>
  login((await createUser({ isAdmin: true })).user);

async function place(agent, product, qty = 1, method = 'PayPal') {
  const res = await agent
    .post('/api/orders')
    .send(orderBody(product, qty, method));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

async function pay(agent, order) {
  vi.spyOn(paypalClient, 'createOrder').mockResolvedValue({
    id: `PP-${order._id}`,
    status: 'CREATED',
  });
  vi.spyOn(paypalClient, 'getOrder').mockResolvedValue({
    id: `PP-${order._id}`,
    status: 'APPROVED',
  });
  vi.spyOn(paypalClient, 'captureOrder').mockResolvedValue(
    paypalCompleted({
      id: `PP-${order._id}`,
      orderId: order._id,
      value: order.totalPrice.toFixed(2),
    })
  );
  await agent.post(`/api/orders/${order._id}/paypal`);
  return agent
    .put(`/api/orders/${order._id}/pay`)
    .send({ paypalOrderId: `PP-${order._id}` });
}

const stock = async (p) => (await Product.findById(p._id)).countInStock;

describe('order state machine (F1)', () => {
  it('walks pending -> paid -> shipped -> delivered with an audit trail', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    expect(order.status).toBe('pending');
    expect((await pay(agent, order)).body.status).toBe('paid');

    const admin = await adminAgent();
    expect(
      (
        await admin
          .put(`/api/orders/${order._id}/status`)
          .send({ status: 'shipped' })
      ).body.status
    ).toBe('shipped');
    const delivered = await admin
      .put(`/api/orders/${order._id}/status`)
      .send({ status: 'delivered' });
    expect(delivered.body).toMatchObject({
      status: 'delivered',
      isDelivered: true,
      isPaid: true,
    });

    const events = (await agent.get(`/api/orders/${order._id}/events`)).body;
    expect(events.map((e) => `${e.from}->${e.to}`)).toEqual([
      'null->pending',
      'pending->paid',
      'paid->shipped',
      'shipped->delivered',
    ]);
    // customers see a reduced view of the audit log
    expect(events[2].actor).toEqual({ type: 'admin' });
  });

  it('rejects illegal transitions with 409', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    const admin = await adminAgent();
    expect(
      (
        await admin
          .put(`/api/orders/${order._id}/status`)
          .send({ status: 'shipped' })
      ).status
    ).toBe(409); // unpaid PayPal
    expect(
      (
        await admin
          .put(`/api/orders/${order._id}/status`)
          .send({ status: 'delivered' })
      ).status
    ).toBe(409);
    expect(
      (
        await admin
          .put(`/api/orders/${order._id}/status`)
          .send({ status: 'paid' })
      ).status
    ).toBe(400); // not settable by hand
  });

  it('lets cash-on-delivery orders ship unpaid and marks them paid on delivery', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product, 1, 'CashOnDelivery');
    expect(order.reservationExpiresAt).toBeNull();
    const admin = await adminAgent();
    await admin
      .put(`/api/orders/${order._id}/status`)
      .send({ status: 'shipped' })
      .expect(200);
    const res = await admin
      .put(`/api/orders/${order._id}/status`)
      .send({ status: 'delivered' });
    expect(res.body).toMatchObject({ status: 'delivered', isPaid: true });
  });

  it('only one of two concurrent transitions wins', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    const actor = { type: 'system', label: 'test' };
    const results = await Promise.allSettled([
      transition(order._id, 'cancelled', { actor }),
      transition(order._id, 'cancelled', { actor }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await OrderEvent.countDocuments({ order: order._id, to: 'cancelled' })
    ).toBe(1);
    expect(await stock(product)).toBe(10); // restocked exactly once
  });

  it('customers can cancel unpaid orders and get stock back; not paid ones', async () => {
    const product = await createProduct({ countInStock: 3 });
    const { agent } = await buyer();
    const order = await place(agent, product, 2);
    expect(await stock(product)).toBe(1);
    const res = await agent.post(`/api/orders/${order._id}/cancel`);
    expect(res.body.status).toBe('cancelled');
    expect(await stock(product)).toBe(3);

    const other = await place(agent, product, 1);
    await pay(agent, other);
    expect((await agent.post(`/api/orders/${other._id}/cancel`)).status).toBe(
      409
    );
  });

  it("a stranger can't cancel someone else's order", async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    const stranger = await buyer();
    expect(
      (await stranger.agent.post(`/api/orders/${order._id}/cancel`)).status
    ).toBe(404);
  });

  it('refunds through PayPal and restocks if the order had not shipped', async () => {
    const product = await createProduct({ countInStock: 5 });
    const { agent } = await buyer();
    const order = await place(agent, product, 2);
    await pay(agent, order);
    const refund = vi
      .spyOn(paypalClient, 'refundCapture')
      .mockResolvedValue({ id: 'RF-1', status: 'COMPLETED' });
    const admin = await adminAgent();
    const res = await admin
      .put(`/api/orders/${order._id}/status`)
      .send({ status: 'refunded', reason: 'customer request' });
    expect(res.body.status).toBe('refunded');
    expect(refund).toHaveBeenCalledWith(
      `CAP-PP-${order._id}`,
      `refund-${order._id}`
    );
    expect(await stock(product)).toBe(5);
  });

  it('audit events are append-only', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    await expect(
      OrderEvent.updateMany({ order: order._id }, { to: 'paid' })
    ).rejects.toThrow(/append-only/);
    await expect(OrderEvent.deleteMany({ order: order._id })).rejects.toThrow(
      /append-only/
    );
  });

  it('exposes the next allowed statuses', async () => {
    expect(
      nextStatuses({ status: 'pending', paymentMethod: 'PayPal' })
    ).toEqual(['paid', 'cancelled']);
    expect(
      nextStatuses({ status: 'pending', paymentMethod: 'CashOnDelivery' })
    ).toEqual(['shipped', 'cancelled']);
    expect(
      nextStatuses({ status: 'delivered', paymentMethod: 'PayPal' })
    ).toEqual(['refunded']);
  });
});

describe('inventory reservation with TTL (F2)', () => {
  it('sets a reservation deadline for PayPal orders', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    const ttl =
      new Date(order.reservationExpiresAt) - new Date(order.createdAt);
    expect(ttl).toBeGreaterThan(29 * 60_000);
    expect(ttl).toBeLessThanOrEqual(30 * 60_000 + 1000);
  });

  it('the sweeper cancels expired reservations and releases stock', async () => {
    const product = await createProduct({ countInStock: 4 });
    const { agent } = await buyer();
    const expired = await place(agent, product, 2);
    const fresh = await place(agent, product, 1);
    await Order.updateOne(
      { _id: expired._id },
      { reservationExpiresAt: new Date(Date.now() - 1000) }
    );
    expect(await stock(product)).toBe(1);

    expect(await expireReservations()).toBe(1);
    expect(await expireReservations()).toBe(0); // idempotent
    expect((await Order.findById(expired._id)).status).toBe('cancelled');
    expect((await Order.findById(fresh._id)).status).toBe('pending');
    expect(await stock(product)).toBe(3);
    const ev = await OrderEvent.findOne({
      order: expired._id,
      to: 'cancelled',
    });
    expect(ev.actor.type).toBe('system');
  });

  it('refuses to start or capture a payment after the reservation expired', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    await Order.updateOne(
      { _id: order._id },
      { reservationExpiresAt: new Date(Date.now() - 1000) }
    );
    const capture = vi.spyOn(paypalClient, 'captureOrder');
    const res = await agent.post(`/api/orders/${order._id}/paypal`);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/expired/);
    expect(capture).not.toHaveBeenCalled();
    expect((await Order.findById(order._id)).status).toBe('cancelled');
  });

  it('refunds a capture that lands after the sweeper cancelled the order', async () => {
    const product = await createProduct();
    const { agent } = await buyer();
    const order = await place(agent, product);
    vi.spyOn(paypalClient, 'createOrder').mockResolvedValue({
      id: 'PP-LATE',
      status: 'CREATED',
    });
    await agent.post(`/api/orders/${order._id}/paypal`);
    vi.spyOn(paypalClient, 'getOrder').mockResolvedValue({
      id: 'PP-LATE',
      status: 'APPROVED',
    });
    // the sweeper wins the race while PayPal is capturing
    vi.spyOn(paypalClient, 'captureOrder').mockImplementation(async () => {
      await transition(order._id, 'cancelled', { actor: { type: 'system' } });
      return paypalCompleted({
        id: 'PP-LATE',
        orderId: order._id,
        value: order.totalPrice.toFixed(2),
      });
    });
    const refund = vi
      .spyOn(paypalClient, 'refundCapture')
      .mockResolvedValue({ status: 'COMPLETED' });
    const res = await agent
      .put(`/api/orders/${order._id}/pay`)
      .send({ paypalOrderId: 'PP-LATE' });
    expect(res.status).toBe(409);
    expect(refund).toHaveBeenCalledOnce();
  });
});
