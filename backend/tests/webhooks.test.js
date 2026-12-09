import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import Order from '../models/orderModel.js';
import WebhookEvent from '../models/webhookEventModel.js';
import { paypalClient } from '../services/paypal.js';
import { HttpError } from '../lib/httpError.js';
import { app, createProduct, createUser, login, orderBody } from './helpers.js';

async function pendingOrder() {
  const product = await createProduct({ price: 20 });
  const agent = await login((await createUser()).user);
  const res = await agent.post('/api/orders').send(orderBody(product));
  return res.body;
}

const captureEvent = (order, overrides = {}) => ({
  id: `WH-${Math.random().toString(36).slice(2)}`,
  event_type: 'PAYMENT.CAPTURE.COMPLETED',
  resource: {
    id: 'CAP-WH-1',
    status: 'COMPLETED',
    custom_id: String(order._id),
    amount: { currency_code: 'USD', value: order.totalPrice.toFixed(2) },
    supplementary_data: { related_ids: { order_id: 'PP-WH-1' } },
    ...overrides,
  },
});

const send = (event) => request(app).post('/api/webhooks/paypal').send(event);

describe('PayPal webhooks (F3)', () => {
  it('rejects events with an invalid signature', async () => {
    vi.spyOn(paypalClient, 'verifyWebhookSignature').mockResolvedValue(false);
    const order = await pendingOrder();
    expect((await send(captureEvent(order))).status).toBe(401);
    expect((await Order.findById(order._id)).isPaid).toBe(false);
  });

  it('marks the order paid on PAYMENT.CAPTURE.COMPLETED, idempotently', async () => {
    const verify = vi
      .spyOn(paypalClient, 'verifyWebhookSignature')
      .mockResolvedValue(true);
    const order = await pendingOrder();
    const event = captureEvent(order);
    const first = await send(event);
    expect(first.body).toMatchObject({
      received: true,
      outcome: 'order marked paid',
    });
    const fresh = await Order.findById(order._id);
    expect(fresh).toMatchObject({ status: 'paid', isPaid: true });
    expect(fresh.paymentResult.captureId).toBe('CAP-WH-1');

    const replay = await send(event);
    expect(replay.body).toMatchObject({ duplicate: true });
    expect(await WebhookEvent.countDocuments()).toBe(1);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it('ignores captures whose amount does not match', async () => {
    vi.spyOn(paypalClient, 'verifyWebhookSignature').mockResolvedValue(true);
    const order = await pendingOrder();
    const res = await send(
      captureEvent(order, { amount: { currency_code: 'USD', value: '0.01' } })
    );
    expect(res.body.outcome).toMatch(/mismatch/);
    expect((await Order.findById(order._id)).isPaid).toBe(false);
  });

  it('is a no-op when the browser flow already paid the order', async () => {
    vi.spyOn(paypalClient, 'verifyWebhookSignature').mockResolvedValue(true);
    const order = await pendingOrder();
    await Order.updateOne({ _id: order._id }, { status: 'paid', isPaid: true });
    const res = await send(captureEvent(order));
    expect(res.body.outcome).toMatch(/noop/);
  });

  it('moves the order to refunded on PAYMENT.CAPTURE.REFUNDED', async () => {
    vi.spyOn(paypalClient, 'verifyWebhookSignature').mockResolvedValue(true);
    const order = await pendingOrder();
    await send(captureEvent(order));
    const res = await send({
      id: 'WH-REFUND-1',
      event_type: 'PAYMENT.CAPTURE.REFUNDED',
      resource: {
        id: 'RF-9',
        links: [
          {
            rel: 'up',
            href: 'https://api.sandbox.paypal.com/v2/payments/captures/CAP-WH-1',
          },
        ],
      },
    });
    expect(res.body.outcome).toBe('order refunded');
    expect((await Order.findById(order._id)).status).toBe('refunded');
  });

  it('returns 503 when PayPal webhooks are not configured', async () => {
    const order = await pendingOrder();
    vi.spyOn(paypalClient, 'verifyWebhookSignature').mockRejectedValue(
      new HttpError(503, 'PAYPAL_WEBHOOK_ID is not configured')
    );
    expect((await send(captureEvent(order))).status).toBe(503);
  });
});
