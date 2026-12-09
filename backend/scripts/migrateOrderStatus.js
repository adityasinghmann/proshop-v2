// One-off migration for orders created before the status field existed.
// Usage: npm run migrate:orders
import mongoose from 'mongoose';
import config from '../config/env.js';
import logger from '../lib/logger.js';
import { connectDB } from '../config/db.js';
import Order from '../models/orderModel.js';

async function run() {
  await connectDB(config.mongoUri);
  const missing = { status: { $exists: false } };
  const steps = [
    [{ ...missing, isDelivered: true }, 'delivered'],
    [{ ...missing, isPaid: true }, 'paid'],
    [missing, 'pending'],
  ];
  for (const [filter, status] of steps) {
    const res = await Order.updateMany(filter, {
      $set: { status, stockReleased: false },
    });
    logger.info({ status, updated: res.modifiedCount }, 'Migrated orders');
  }
  await mongoose.disconnect();
}

run().catch((err) => {
  logger.error({ err }, 'Migration failed');
  process.exit(1);
});
