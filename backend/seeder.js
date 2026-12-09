import crypto from 'node:crypto';
import mongoose from 'mongoose';
import config from './config/env.js';
import logger from './lib/logger.js';
import { connectDB } from './config/db.js';
import users from './data/users.js';
import products, { seedReviews } from './data/products.js';
import User from './models/userModel.js';
import Product from './models/productModel.js';
import './models/orderModel.js';
import './models/orderEventModel.js';
import './models/webhookEventModel.js';

if (config.isProd && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
  logger.error(
    'Refusing to seed a production database (set SEED_ALLOW_PRODUCTION=true to override)'
  );
  process.exit(1);
}

async function wipe() {
  await Promise.all(
    Object.values(mongoose.models).map((m) =>
      m.deleteMany({}, { allowAuditMutation: true })
    )
  );
}

async function importData() {
  await wipe();
  // Passwords come from the environment, or are generated and printed once.
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ||
    crypto.randomBytes(9).toString('base64url') + '1a';
  const customerPassword = process.env.SEED_USER_PASSWORD || 'Customer123';
  const created = [];
  for (const u of users) {
    // User.create runs the hashing hook (insertMany would not).
    created.push(
      await User.create({
        ...u,
        password: u.isAdmin ? adminPassword : customerPassword,
      })
    );
  }
  const admin = created.find((u) => u.isAdmin);
  const customers = created.filter((u) => !u.isAdmin);
  await Product.insertMany(
    products.map((p) => {
      const reviews = (seedReviews[p.name] ?? []).map(
        ([rating, comment], i) => {
          const author = customers[i % customers.length];
          return { name: author.name, user: author._id, rating, comment };
        }
      );
      const rating = reviews.length
        ? Math.round(
            (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 100
          ) / 100
        : 0;
      return {
        ...p,
        user: admin._id,
        reviews,
        numReviews: reviews.length,
        rating,
      };
    })
  );
  logger.info(
    {
      admin: admin.email,
      adminPassword: process.env.SEED_ADMIN_PASSWORD
        ? '(from SEED_ADMIN_PASSWORD)'
        : adminPassword,
      customerPassword: process.env.SEED_USER_PASSWORD
        ? '(from SEED_USER_PASSWORD)'
        : customerPassword,
    },
    `Seeded ${created.length} users and ${products.length} products`
  );
}

async function run() {
  await connectDB(config.mongoUri);
  try {
    if (process.argv[2] === '-d') {
      await wipe();
      logger.info('Data destroyed');
    } else {
      await importData();
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  logger.error({ err }, 'Seeding failed');
  process.exit(1);
});
