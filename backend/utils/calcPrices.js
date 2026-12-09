import config from '../config/env.js';
import { fromCents, toCents } from '../lib/money.js';

// Computes order totals in integer cents to avoid floating point drift.
// Items must carry the DB price (never the client's).
export function calcPrices(orderItems, pricing = config.pricing) {
  const itemsCents = orderItems.reduce(
    (acc, item) => acc + toCents(item.price) * item.qty,
    0
  );
  const shippingCents =
    itemsCents > toCents(pricing.freeShippingThreshold)
      ? 0
      : toCents(pricing.shippingFlatFee);
  const taxCents = Math.round(itemsCents * pricing.taxRate);
  const totalCents = itemsCents + shippingCents + taxCents;

  return {
    itemsPrice: fromCents(itemsCents),
    shippingPrice: fromCents(shippingCents),
    taxPrice: fromCents(taxCents),
    totalPrice: fromCents(totalCents),
    totalCents,
  };
}
