import asyncHandler from '../middleware/asyncHandler.js';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import config from '../config/env.js';
import { calcPrices } from '../utils/calcPrices.js';
import { releaseStock, reserveStock } from '../services/inventory.js';
import { paypalClient, summarizeCapture } from '../services/paypal.js';
import {
  SYSTEM,
  actorFromReq,
  nextStatuses,
  recordCreated,
  restockOnce,
  transition,
} from '../services/orderStateMachine.js';
import OrderEvent from '../models/orderEventModel.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/httpError.js';
import { formatAmount, toCents } from '../lib/money.js';
import logger from '../lib/logger.js';

const isOwner = (order, user) =>
  String(order.user?._id ?? order.user) === String(user._id);

// Owners and admins may see an order. Everyone else gets a 404 (not 403) so
// order ids cannot be probed.
async function loadOrderFor(req, { adminAllowed = true } = {}) {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  const allowed =
    isOwner(order, req.user) || (adminAllowed && req.user.isAdmin);
  if (!allowed) throw notFound('Order not found');
  return order;
}

// Expired reservations are cancelled lazily here too, not only by the sweeper,
// so a buyer can never pay for stock that has already been released.
async function assertPayable(order, req) {
  if (order.paymentMethod !== 'PayPal')
    throw badRequest('Order is not paid with PayPal');
  if (order.status !== 'pending')
    throw conflict(
      order.isPaid ? 'Order is already paid' : `Order is ${order.status}`
    );
  if (order.reservationExpiresAt && order.reservationExpiresAt <= new Date()) {
    await transition(order._id, 'cancelled', {
      actor: SYSTEM('reservation'),
      reason: 'reservation expired',
      requestId: req.id,
      set: { cancelReason: 'Reservation expired before payment' },
    }).catch(() => {});
    throw conflict('Your reservation expired. Please place the order again.');
  }
}

const paginate = async (filter, { page, limit }, populate) => {
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(populate ?? '')
      .lean(),
  ]);
  return { orders, page, pages: Math.max(1, Math.ceil(total / limit)), total };
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
export const addOrderItems = asyncHandler(async (req, res) => {
  const { orderItems, shippingAddress, paymentMethod } = req.body;

  // Merge duplicate lines for the same product.
  const qtyByProduct = new Map();
  for (const { product, qty } of orderItems) {
    qtyByProduct.set(product, (qtyByProduct.get(product) ?? 0) + qty);
  }

  // Never trust client prices, names or images: everything but qty comes
  // from the database.
  const products = await Product.find({
    _id: { $in: [...qtyByProduct.keys()] },
  })
    .select('name image price countInStock')
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const unknown = [...qtyByProduct.keys()].filter((id) => !byId.has(id));
  if (unknown.length) {
    throw badRequest(
      'Unknown product in order',
      unknown.map((id) => ({
        path: 'orderItems',
        message: `Unknown product ${id}`,
      }))
    );
  }

  const lines = [...qtyByProduct].map(([id, qty]) => {
    const p = byId.get(id);
    if (qty > config.pricing.maxQtyPerItem) {
      throw badRequest(
        `At most ${config.pricing.maxQtyPerItem} of "${p.name}" per order`
      );
    }
    return {
      product: p._id,
      name: p.name,
      image: p.image,
      price: p.price,
      qty,
    };
  });

  const { itemsPrice, taxPrice, shippingPrice, totalPrice } = calcPrices(lines);

  await reserveStock(lines);

  const isPayPal = paymentMethod === 'PayPal';
  const order = await Order.create({
    status: 'pending',
    reservationExpiresAt: isPayPal
      ? new Date(Date.now() + config.reservation.ttlMinutes * 60_000)
      : null,
    orderItems: lines,
    user: req.user._id,
    shippingAddress,
    paymentMethod,
    currency: config.pricing.currency,
    itemsPrice,
    taxPrice,
    shippingPrice,
    totalPrice,
  }).catch(async (err) => {
    await releaseStock(lines); // never leak a reservation
    throw err;
  });
  await recordCreated(order, actorFromReq(req), req.id);

  res.status(201).json(order);
});

// @desc    Get logged in user orders
// @route   GET /api/orders/mine?page=&limit=
// @access  Private
export const getMyOrders = asyncHandler(async (req, res) => {
  res.json(await paginate({ user: req.user._id }, req.query));
});

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private (owner or admin)
export const getOrderById = asyncHandler(async (req, res) => {
  const order = await loadOrderFor(req);
  await order.populate('user', 'name email');
  res.json({ ...order.toJSON(), nextStatuses: nextStatuses(order) });
});

// @desc    Create (or reuse) the PayPal order for this order, server-side, so
//          the amount always comes from the database.
// @route   POST /api/orders/:id/paypal
// @access  Private (owner)
export const createPayPalOrder = asyncHandler(async (req, res) => {
  const order = await loadOrderFor(req, { adminAllowed: false });
  await assertPayable(order, req);

  if (order.paypalOrderId) {
    const existing = await paypalClient.getOrder(order.paypalOrderId);
    if (['CREATED', 'APPROVED', 'SAVED'].includes(existing.status)) {
      return res.json({ id: existing.id });
    }
  }

  const created = await paypalClient.createOrder({
    orderId: order._id,
    amount: formatAmount(toCents(order.totalPrice)),
    currency: order.currency,
  });
  order.paypalOrderId = created.id;
  await order.save();
  res.status(201).json({ id: created.id });
});

// @desc    Capture the approved PayPal order and mark our order paid
// @route   PUT /api/orders/:id/pay
// @access  Private (owner)
export const updateOrderToPaid = asyncHandler(async (req, res) => {
  const { paypalOrderId } = req.body;
  const order = await loadOrderFor(req, { adminAllowed: false });

  await assertPayable(order, req);
  if (!order.paypalOrderId || order.paypalOrderId !== paypalOrderId) {
    throw badRequest('PayPal transaction does not belong to this order');
  }
  if (
    await Order.exists({
      'paymentResult.id': paypalOrderId,
      _id: { $ne: order._id },
    })
  ) {
    throw conflict('Transaction has been used before');
  }

  let paypalOrder = await paypalClient.getOrder(paypalOrderId);
  if (paypalOrder.status === 'APPROVED') {
    paypalOrder = await paypalClient.captureOrder(
      paypalOrderId,
      `capture-${order._id}`
    );
  }
  const capture = summarizeCapture(paypalOrder);

  if (
    capture.orderStatus !== 'COMPLETED' ||
    capture.captureStatus !== 'COMPLETED'
  ) {
    throw badRequest('Payment not completed');
  }

  const expectedCents = toCents(order.totalPrice);
  const problems = [];
  if (capture.currency !== order.currency) problems.push('currency');
  if (!capture.amount || toCents(capture.amount) !== expectedCents)
    problems.push('amount');
  if (capture.customId && capture.customId !== String(order._id))
    problems.push('order reference');

  if (problems.length) {
    await refundQuietly(capture, order, req.log);
    throw badRequest(
      `Payment verification failed: wrong ${problems.join(', ')}`
    );
  }

  const updated = await markPaid(order, paypalOrderId, capture, {
    actor: actorFromReq(req),
    requestId: req.id,
    log: req.log,
  });
  res.json(updated);
});

/**
 * Moves a pending order to paid with the verified capture details. Shared by
 * the browser flow (PUT /pay) and the PayPal webhook. If the order can no
 * longer be paid (e.g. the reservation was released meanwhile) the capture is
 * refunded so the customer is never charged for an order we won't ship.
 */
export async function markPaid(
  order,
  paypalOrderId,
  capture,
  { actor, requestId, log = logger }
) {
  try {
    return await transition(order._id, 'paid', {
      actor,
      requestId,
      reason: 'payment captured',
      meta: {
        paypalOrderId,
        captureId: capture.captureId,
        amount: capture.amount,
        currency: capture.currency,
      },
      set: {
        paymentResult: {
          id: paypalOrderId,
          captureId: capture.captureId,
          status: capture.captureStatus,
          update_time: capture.updateTime,
          email_address: capture.payerEmail,
        },
      },
    });
  } catch (err) {
    const fresh = await Order.findById(order._id)
      .select('status paymentResult')
      .lean();
    if (
      fresh?.status !== 'pending' &&
      fresh?.paymentResult?.captureId === capture.captureId
    ) {
      return Order.findById(order._id); // already paid by this very capture (webhook raced us)
    }
    if (err.code === 11000) {
      await refundQuietly(capture, order, log);
      throw conflict('Transaction has been used before');
    }
    if (err.status === 409) {
      await refundQuietly(capture, order, log);
      throw conflict('Order can no longer be paid; the payment was refunded');
    }
    throw err;
  }
}

async function refundQuietly(capture, order, log = logger) {
  if (!capture.captureId) return;
  try {
    await paypalClient.refundCapture(
      capture.captureId,
      `refund-${order._id}-${capture.captureId}`
    );
    log.warn(
      { orderId: order._id, captureId: capture.captureId },
      'Refunded mismatched PayPal capture'
    );
  } catch (err) {
    log.error(
      { err, orderId: order._id },
      'Failed to refund mismatched PayPal capture'
    );
  }
}

// @desc    Update order to delivered (kept for API compatibility: ships
//          first if needed, recording both transitions)
// @route   PUT /api/orders/:id/deliver
// @access  Private/Admin
export const updateOrderToDelivered = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  if (order.status === 'delivered')
    throw conflict('Order is already delivered');
  const opts = { actor: actorFromReq(req), requestId: req.id };
  if (order.status !== 'shipped') await transition(order._id, 'shipped', opts);
  res.json(await deliver(order, opts));
});

const deliver = (order, opts) =>
  transition(order._id, 'delivered', {
    ...opts,
    // cash is collected on delivery
    set:
      order.paymentMethod === 'CashOnDelivery' && !order.isPaid
        ? { isPaid: true, paidAt: new Date() }
        : {},
  });

// @desc    Move an order through its lifecycle (ship, deliver, cancel, refund)
// @route   PUT /api/orders/:id/status   { status, reason? }
// @access  Private/Admin
export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status, reason } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  const opts = { actor: actorFromReq(req), requestId: req.id, reason };

  if (status === 'delivered') return res.json(await deliver(order, opts));

  if (status === 'refunded' && order.paymentMethod === 'PayPal') {
    if (!nextStatuses(order).includes('refunded')) {
      throw conflict(
        `Cannot change order from "${order.status}" to "refunded"`
      );
    }
    const captureId = order.paymentResult?.captureId;
    if (!captureId) throw conflict('No PayPal capture to refund');
    const refund = await paypalClient.refundCapture(
      captureId,
      `refund-${order._id}`
    );
    return res.json(
      await transition(order._id, 'refunded', {
        ...opts,
        meta: { refundId: refund.id, refundStatus: refund.status },
      })
    );
  }

  if (status === 'cancelled')
    opts.set = { cancelReason: reason ?? 'Cancelled by admin' };
  res.json(await transition(order._id, status, opts));
});

// @desc    Cancel my unpaid order (releases the reserved stock)
// @route   POST /api/orders/:id/cancel
// @access  Private (owner) / Admin
export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await loadOrderFor(req);
  if (order.status !== 'pending')
    throw conflict('Only unpaid orders can be cancelled');
  if (!isOwner(order, req.user) && !req.user.isAdmin) throw forbidden();
  res.json(
    await transition(order._id, 'cancelled', {
      actor: actorFromReq(req),
      requestId: req.id,
      reason: req.body?.reason ?? 'cancelled by customer',
      set: { cancelReason: 'Cancelled by customer' },
    })
  );
});

// @desc    Audit trail of an order's status changes
// @route   GET /api/orders/:id/events
// @access  Private (owner or admin)
export const getOrderEvents = asyncHandler(async (req, res) => {
  const order = await loadOrderFor(req);
  const events = await OrderEvent.find({ order: order._id })
    .sort({ createdAt: 1 })
    .select(req.user.isAdmin ? '-__v' : 'from to reason createdAt actor.type')
    .lean();
  res.json(events);
});

/** Cancels unpaid PayPal orders whose reservation has expired. */
export async function expireReservations({
  now = new Date(),
  batch = 200,
  log = logger,
} = {}) {
  const expired = await Order.find({
    status: 'pending',
    reservationExpiresAt: { $lte: now },
  })
    .select('_id')
    .limit(batch)
    .lean();
  let cancelled = 0;
  for (const { _id } of expired) {
    try {
      await transition(_id, 'cancelled', {
        actor: SYSTEM('reservation-sweeper'),
        reason: 'reservation expired',
        set: { cancelReason: 'Reservation expired before payment' },
        extraFilter: { reservationExpiresAt: { $lte: now } },
      });
      cancelled += 1;
    } catch (err) {
      if (err.status !== 409)
        log.error({ err, orderId: _id }, 'Failed to expire reservation');
    }
  }
  if (cancelled) log.info({ cancelled }, 'Released expired stock reservations');
  return cancelled;
}

export { restockOnce };

// @desc    Get all orders
// @route   GET /api/orders?page=&limit=
// @access  Private/Admin
export const getOrders = asyncHandler(async (req, res) => {
  const { status } = req.query;
  res.json(
    await paginate(status ? { status } : {}, req.query, {
      path: 'user',
      select: 'name',
    })
  );
});

// @desc    PayPal client id for the browser SDK
// @route   GET /api/config/paypal
// @access  Public
export const getPayPalConfig = (_req, res) => {
  res.json({
    clientId: config.paypal.clientId ?? null,
    currency: config.pricing.currency,
  });
};
