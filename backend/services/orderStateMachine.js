import Order from '../models/orderModel.js';
import OrderEvent from '../models/orderEventModel.js';
import { conflict, notFound } from '../lib/httpError.js';
import { releaseStock } from './inventory.js';

/**
 * Allowed transitions. Each target lists the states it can be reached from,
 * optionally with an extra condition on the order document. The transition
 * is a single conditional findOneAndUpdate, so concurrent requests (a
 * payment racing the reservation sweeper, two admins clicking at once)
 * cannot both win.
 *
 *   pending --pay--> paid --ship--> shipped --deliver--> delivered
 *      |  \                  \            \                  \
 *      |   `--ship (COD)--> shipped        `------refund------`--> refunded
 *      `--cancel--> cancelled          paid --refund--> refunded
 */
export const TRANSITIONS = {
  paid: [{ from: 'pending', where: { paymentMethod: 'PayPal' } }],
  shipped: [
    { from: 'paid' },
    { from: 'pending', where: { paymentMethod: 'CashOnDelivery' } },
  ],
  delivered: [{ from: 'shipped' }],
  cancelled: [{ from: 'pending' }],
  refunded: [{ from: 'paid' }, { from: 'shipped' }, { from: 'delivered' }],
};

/** Which targets are currently reachable from an order (for the UI). */
export function nextStatuses(order) {
  return Object.entries(TRANSITIONS)
    .filter(([, rules]) =>
      rules.some(
        (r) =>
          r.from === order.status &&
          Object.entries(r.where ?? {}).every(([k, v]) => order[k] === v)
      )
    )
    .map(([to]) => to);
}

const sideEffects = (to, now) =>
  ({
    paid: { isPaid: true, paidAt: now, reservationExpiresAt: null },
    shipped: { shippedAt: now, reservationExpiresAt: null },
    delivered: { isDelivered: true, deliveredAt: now },
    cancelled: { cancelledAt: now, reservationExpiresAt: null },
    refunded: { refundedAt: now },
  })[to];

/**
 * Atomically moves an order to `to` if the transition is allowed from its
 * current state, records an audit event and runs follow-up effects
 * (restocking on cancel / refund-before-shipping).
 *
 * @returns the updated order document
 * @throws 404 if the order doesn't exist, 409 if the transition is invalid
 */
export async function transition(
  orderId,
  to,
  { actor, reason, requestId, meta, set = {}, extraFilter = {} } = {}
) {
  const rules = TRANSITIONS[to];
  if (!rules) throw conflict(`Unknown status "${to}"`);
  const now = new Date();

  const before = await Order.findOneAndUpdate(
    {
      _id: orderId,
      ...extraFilter,
      $or: rules.map((r) => ({ status: r.from, ...r.where })),
    },
    { $set: { status: to, ...sideEffects(to, now), ...set } },
    { new: false }
  );

  if (!before) {
    const current = await Order.findById(orderId).select('status').lean();
    if (!current) throw notFound('Order not found');
    throw conflict(`Cannot change order from "${current.status}" to "${to}"`);
  }

  await OrderEvent.create({
    order: orderId,
    from: before.status,
    to,
    actor,
    reason,
    requestId,
    meta,
  });

  const restock =
    to === 'cancelled' || (to === 'refunded' && before.status === 'paid');
  if (restock) await restockOnce(orderId, before.orderItems);

  return Order.findById(orderId);
}

/** Releases an order's reserved stock exactly once (guarded by a flag). */
export async function restockOnce(orderId, items) {
  const claimed = await Order.updateOne(
    { _id: orderId, stockReleased: false },
    { $set: { stockReleased: true } }
  );
  if (claimed.modifiedCount === 1) {
    await releaseStock(items.map((i) => ({ product: i.product, qty: i.qty })));
  }
}

export const recordCreated = (order, actor, requestId) =>
  OrderEvent.create({
    order: order._id,
    from: null,
    to: 'pending',
    actor,
    requestId,
    reason: 'order placed',
  });

export const actorFromReq = (req) => ({
  type: req.user?.isAdmin ? 'admin' : 'user',
  user: req.user?._id,
  label: req.user?.email,
});

export const SYSTEM = (label) => ({ type: 'system', label });
