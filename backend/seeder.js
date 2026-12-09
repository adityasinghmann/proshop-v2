import crypto from 'node:crypto';
import mongoose from 'mongoose';
import config from './config/env.js';
import logger from './lib/logger.js';
import { connectDB } from './config/db.js';
import users from './data/users.js';
import products from './data/products.js';
import User from './models/userModel.js';
import Product from './models/productModel.js';
import './models/orderModel.js';

if (config.isProd && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
  logger.error(
    'Refusing to seed a production database (set SEED_ALLOW_PRODUCTION=true to override)'
  );
  process.exit(1);
}

async function wipe() {
  await Promise.all(
    Object.values(mongoose.models).map((m) => m.deleteMany({}))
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
  await Product.insertMany(products.map((p) => ({ ...p, user: admin._id })));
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
