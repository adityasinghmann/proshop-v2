import Product from '../models/productModel.js';
import { conflict } from '../lib/httpError.js';

/**
 * Atomically reserves stock for every line. Each decrement only succeeds if
 * enough stock remains ({ countInStock: { $gte: qty } }), so concurrent orders
 * can never drive stock negative. If any line fails, the lines already
 * reserved are rolled back and a 409 is thrown.
 */
export async function reserveStock(lines) {
  const reserved = [];
  for (const line of lines) {
    const res = await Product.updateOne(
      { _id: line.product, countInStock: { $gte: line.qty } },
      { $inc: { countInStock: -line.qty } }
    );
    if (res.modifiedCount !== 1) {
      await releaseStock(reserved);
      throw conflict(`Not enough stock for "${line.name}"`);
    }
    reserved.push(line);
  }
}

export async function releaseStock(lines) {
  if (!lines.length) return;
  await Product.bulkWrite(
    lines.map((l) => ({
      updateOne: {
        filter: { _id: l.product },
        update: { $inc: { countInStock: l.qty } },
      },
    }))
  );
}
