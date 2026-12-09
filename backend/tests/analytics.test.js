import { describe, expect, it } from 'vitest';
import Order from '../models/orderModel.js';
import {
  createProduct,
  createUser,
  login,
  shippingAddress,
} from './helpers.js';

const makeOrder = (
  user,
  product,
  { qty = 1, status = 'paid', daysAgo = 0, method = 'PayPal' } = {}
) => {
  const at = new Date(Date.now() - daysAgo * 86_400_000);
  const total = product.price * qty;
  return Order.create({
    user: user._id,
    orderItems: [
      {
        name: product.name,
        qty,
        image: product.image,
        price: product.price,
        product: product._id,
      },
    ],
    shippingAddress,
    paymentMethod: method,
    itemsPrice: total,
    taxPrice: 0,
    shippingPrice: 0,
    totalPrice: total,
    status,
    isPaid: status !== 'pending' && status !== 'cancelled',
    paidAt: at,
    createdAt: at,
  });
};

describe('admin analytics (F6)', () => {
  it('aggregates revenue, AOV, daily series and top products', async () => {
    const { user } = await createUser();
    const board = await createProduct({ name: 'Board', price: 100 });
    const caps = await createProduct({ name: 'Caps', price: 10.1 });
    await makeOrder(user, board, { qty: 2 });
    await makeOrder(user, caps, { qty: 3, status: 'delivered', daysAgo: 1 });
    await makeOrder(user, board, { status: 'pending' });
    await makeOrder(user, board, { status: 'cancelled' });
    await makeOrder(user, board, { daysAgo: 60 }); // outside the window

    const admin = await login((await createUser({ isAdmin: true })).user);
    const res = await admin.get('/api/admin/analytics?days=7');
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      revenue: 230.3,
      paidOrders: 2,
      totalOrders: 4,
      averageOrderValue: 115.15,
      conversionRate: 50,
    });
    expect(res.body.revenueByDay).toHaveLength(7);
    expect(res.body.revenueByDay.at(-1).revenue).toBe(200);
    expect(res.body.topProducts.map((p) => [p.name, p.qty, p.revenue])).toEqual(
      [
        ['Board', 2, 200],
        ['Caps', 3, 30.3],
      ]
    );
    expect(res.body.statusBreakdown).toMatchObject({
      paid: 1,
      delivered: 1,
      pending: 1,
      cancelled: 1,
    });
  });

  it('is admin-only', async () => {
    const agent = await login((await createUser()).user);
    expect((await agent.get('/api/admin/analytics')).status).toBe(403);
  });
});
