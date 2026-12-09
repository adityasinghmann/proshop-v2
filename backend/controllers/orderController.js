import asyncHandler from '../middleware/asyncHandler.js';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import config from '../config/env.js';
import { calcPrices } from '../utils/calcPrices.js';
import { reserveStock } from '../services/inventory.js';
import { paypalClient, summarizeCapture } from '../services/paypal.js';
import { badRequest, conflict, notFound } from '../lib/httpError.js';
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

  const order = await Order.create({
    orderItems: lines,
    user: req.user._id,
    shippingAddress,
    paymentMethod,
    currency: config.pricing.currency,
    itemsPrice,
    taxPrice,
    shippingPrice,
    totalPrice,
  });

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
  res.json(order);
});

// @desc    Create (or reuse) the PayPal order for this order, server-side, so
//          the amount always comes from the database.
// @route   POST /api/orders/:id/paypal
// @access  Private (owner)
export const createPayPalOrder = asyncHandler(async (req, res) => {
  const order = await loadOrderFor(req, { adminAllowed: false });
  if (order.paymentMethod !== 'PayPal')
    throw badRequest('Order is not paid with PayPal');
  if (order.isPaid) throw conflict('Order is already paid');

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

  if (order.paymentMethod !== 'PayPal')
    throw badRequest('Order is not paid with PayPal');
  if (order.isPaid) throw conflict('Order is already paid');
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

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, isPaid: false },
    {
      $set: {
        isPaid: true,
        paidAt: new Date(),
        paymentResult: {
          id: paypalOrderId,
          captureId: capture.captureId,
          status: capture.captureStatus,
          update_time: capture.updateTime,
          email_address: capture.payerEmail,
        },
      },
    },
    { new: true }
  );
  if (!updated) throw conflict('Order is already paid');

  res.json(updated);
});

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

// @desc    Update order to delivered
// @route   PUT /api/orders/:id/deliver
// @access  Private/Admin
export const updateOrderToDelivered = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  if (order.isDelivered) throw conflict('Order is already delivered');

  const isCod = order.paymentMethod === 'CashOnDelivery';
  if (!order.isPaid && !isCod)
    throw conflict('Order must be paid before delivery');

  const now = new Date();
  order.isDelivered = true;
  order.deliveredAt = now;
  if (isCod && !order.isPaid) {
    // Cash is collected on delivery.
    order.isPaid = true;
    order.paidAt = now;
  }
  res.json(await order.save());
});

// @desc    Get all orders
// @route   GET /api/orders?page=&limit=
// @access  Private/Admin
export const getOrders = asyncHandler(async (req, res) => {
  res.json(await paginate({}, req.query, { path: 'user', select: 'name' }));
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
