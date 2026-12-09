import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-long-enough-123';
process.env.BCRYPT_ROUNDS = '4';
process.env.RATE_LIMIT_ENABLED ??= 'false';
process.env.PAYPAL_CLIENT_ID = 'test-client';
process.env.PAYPAL_APP_SECRET = 'test-secret';
process.env.PAYPAL_WEBHOOK_ID = 'WH-TEST';
const dbName = `kartel-test-${crypto.randomUUID()}`;
process.env.MONGO_URI = `${process.env.TEST_MONGO_BASE_URI}${dbName}`;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});

afterEach(async () => {
  vi.restoreAllMocks();
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
