import asyncHandler from '../middleware/asyncHandler.js';
import Order from '../models/orderModel.js';
import { fromCents } from '../lib/money.js';

const REVENUE_STATUSES = ['paid', 'shipped', 'delivered'];
const DAY = 24 * 3600 * 1000;
const dayKey = (d) => d.toISOString().slice(0, 10);

// @desc    Sales analytics for the admin dashboard
// @route   GET /api/admin/analytics?days=30
// @access  Private/Admin
export const getAnalytics = asyncHandler(async (req, res) => {
  const { days } = req.query;
  const today = new Date();
  const since = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) -
      (days - 1) * DAY
  );

  const [facet] = await Order.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        revenue: [
          { $match: { status: { $in: REVENUE_STATUSES } } },
          {
            $group: {
              _id: null,
              cents: {
                $sum: { $round: [{ $multiply: ['$totalPrice', 100] }, 0] },
              },
              orders: { $sum: 1 },
            },
          },
        ],
        byDay: [
          { $match: { status: { $in: REVENUE_STATUSES } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: { $ifNull: ['$paidAt', '$createdAt'] },
                },
              },
              cents: {
                $sum: { $round: [{ $multiply: ['$totalPrice', 100] }, 0] },
              },
              orders: { $sum: 1 },
            },
          },
        ],
        topProducts: [
          { $match: { status: { $in: REVENUE_STATUSES } } },
          { $unwind: '$orderItems' },
          {
            $group: {
              _id: '$orderItems.product',
              name: { $last: '$orderItems.name' },
              image: { $last: '$orderItems.image' },
              qty: { $sum: '$orderItems.qty' },
              cents: {
                $sum: {
                  $round: [
                    {
                      $multiply: ['$orderItems.price', '$orderItems.qty', 100],
                    },
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { cents: -1 } },
          { $limit: 5 },
        ],
        byPaymentMethod: [
          { $match: { status: { $in: REVENUE_STATUSES } } },
          { $group: { _id: '$paymentMethod', count: { $sum: 1 } } },
        ],
      },
    },
  ]);

  const revenue = facet.revenue[0] ?? { cents: 0, orders: 0 };
  const dayMap = new Map(facet.byDay.map((d) => [d._id, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const key = dayKey(new Date(since.getTime() + i * DAY));
    const d = dayMap.get(key);
    return {
      date: key,
      revenue: fromCents(d?.cents ?? 0),
      orders: d?.orders ?? 0,
    };
  });
  const totalOrders = facet.byStatus.reduce((a, s) => a + s.count, 0);

  res.json({
    range: { days, since: dayKey(since), until: dayKey(today) },
    summary: {
      revenue: fromCents(revenue.cents),
      paidOrders: revenue.orders,
      totalOrders,
      averageOrderValue: revenue.orders
        ? fromCents(Math.round(revenue.cents / revenue.orders))
        : 0,
      conversionRate: totalOrders
        ? Math.round((revenue.orders / totalOrders) * 1000) / 10
        : 0,
    },
    revenueByDay: series,
    statusBreakdown: Object.fromEntries(
      facet.byStatus.map((s) => [s._id, s.count])
    ),
    paymentMethods: Object.fromEntries(
      facet.byPaymentMethod.map((p) => [p._id, p.count])
    ),
    topProducts: facet.topProducts.map((p) => ({
      productId: p._id,
      name: p.name,
      image: p.image,
      qty: p.qty,
      revenue: fromCents(p.cents),
    })),
  });
});
