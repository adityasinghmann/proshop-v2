import asyncHandler from '../middleware/asyncHandler.js';
import Order from '../models/orderModel.js';
import WebhookEvent from '../models/webhookEventModel.js';
import { paypalClient } from '../services/paypal.js';
import { SYSTEM, transition } from '../services/orderStateMachine.js';
import { markPaid } from './orderController.js';
import { toCents } from '../lib/money.js';
import { badRequest, unauthorized } from '../lib/httpError.js';
import { isObjectId } from '../middleware/checkObjectId.js';

const actor = SYSTEM('paypal-webhook');

// PayPal links a refund to its capture via the "up" HATEOAS link.
const captureIdFromRefund = (resource) =>
  resource?.links
    ?.find((l) => l.rel === 'up')
    ?.href?.split('/captures/')[1]
    ?.split(/[/?]/)[0];

const handlers = {
  // Server-side confirmation of a capture. Makes the order paid even if the
  // buyer closed the tab before the browser called PUT /pay.
  'PAYMENT.CAPTURE.COMPLETED': async (resource, log) => {
    const orderId = resource.custom_id;
    if (!isObjectId(orderId)) return 'ignored: no order reference';
    const order = await Order.findById(orderId);
    if (!order) return 'ignored: unknown order';
    if (order.status !== 'pending') return `noop: order is ${order.status}`;

    const capture = {
      captureId: resource.id,
      captureStatus: resource.status,
      amount: resource.amount?.value,
      currency: resource.amount?.currency_code,
      updateTime: resource.update_time,
    };
    const paypalOrderId =
      resource.supplementary_data?.related_ids?.order_id ?? order.paypalOrderId;
    if (
      capture.currency !== order.currency ||
      toCents(capture.amount) !== toCents(order.totalPrice)
    ) {
      log.warn(
        { orderId, capture },
        'Webhook capture does not match order total'
      );
      return 'rejected: amount mismatch';
    }
    await markPaid(order, paypalOrderId, capture, { actor, log });
    return 'order marked paid';
  },

  'PAYMENT.CAPTURE.REFUNDED': async (resource) => {
    const captureId = captureIdFromRefund(resource);
    const order =
      captureId &&
      (await Order.findOne({ 'paymentResult.captureId': captureId }));
    if (!order) return 'ignored: unknown capture';
    if (order.status === 'refunded') return 'noop: already refunded';
    await transition(order._id, 'refunded', {
      actor,
      reason: 'refunded in PayPal',
      meta: { refundId: resource.id },
    });
    return 'order refunded';
  },

  'PAYMENT.CAPTURE.REVERSED': async (resource, log) =>
    handlers['PAYMENT.CAPTURE.REFUNDED'](resource, log),

  'PAYMENT.CAPTURE.DENIED': async (resource, log) => {
    log.warn(
      { captureId: resource.id, orderId: resource.custom_id },
      'PayPal capture denied'
    );
    return 'logged';
  },
};

// @desc    PayPal webhook receiver (signature verified, idempotent)
// @route   POST /api/webhooks/paypal
// @access  PayPal only
export const paypalWebhook = asyncHandler(async (req, res) => {
  const event = req.body;
  if (!event?.id || !event?.event_type)
    throw badRequest('Malformed webhook event');

  const verified = await paypalClient.verifyWebhookSignature(
    req.headers,
    event
  );
  if (!verified) throw unauthorized('Invalid webhook signature');

  // Idempotency: PayPal retries deliveries, so each event id is processed once.
  let ledger;
  try {
    ledger = await WebhookEvent.create({
      provider: 'paypal',
      eventId: event.id,
      type: event.event_type,
    });
  } catch (err) {
    if (err.code === 11000)
      return res.json({ received: true, duplicate: true });
    throw err;
  }

  const handler = handlers[event.event_type];
  try {
    const outcome = handler
      ? await handler(event.resource ?? {}, req.log)
      : 'ignored: unhandled type';
    ledger.outcome = outcome;
    ledger.processedAt = new Date();
    await ledger.save();
    req.log.info(
      { eventId: event.id, type: event.event_type, outcome },
      'PayPal webhook processed'
    );
    res.json({ received: true, outcome });
  } catch (err) {
    // Let PayPal retry: forget this delivery so the retry is processed.
    await WebhookEvent.deleteOne({ _id: ledger._id });
    throw err;
  }
});
