import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const bool = (def) =>
  z
    .enum(['true', 'false', '1', '0'])
    .default(def ? 'true' : 'false')
    .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z
    .string()
    .min(
      32,
      'JWT_SECRET must be at least 32 characters (use `openssl rand -hex 32`)'
    ),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  PAGINATION_LIMIT: z.coerce.number().int().min(1).max(100).default(12),
  CLIENT_ORIGIN: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  RATE_LIMIT_ENABLED: bool(true),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CURRENCY: z.string().length(3).default('USD'),
  TAX_RATE: z.coerce.number().min(0).max(1).default(0.15),
  FREE_SHIPPING_THRESHOLD: z.coerce.number().min(0).default(100),
  SHIPPING_FLAT_FEE: z.coerce.number().min(0).default(10),
  MAX_QTY_PER_ITEM: z.coerce.number().int().min(1).default(10),
  RESERVATION_TTL_MINUTES: z.coerce.number().int().min(1).default(30),
  RESERVATION_SWEEP_SECONDS: z.coerce.number().int().min(5).default(60),
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_APP_SECRET: z.string().optional(),
  PAYPAL_API_URL: z.string().url().default('https://api-m.sandbox.paypal.com'),
  PAYPAL_WEBHOOK_ID: z.string().optional(),
  CLOUDINARY_URL: z.string().optional(),
  CLOUDINARY_FOLDER: z.string().default('kartel'),
  UPLOADS_DIR: z.string().default(path.resolve('uploads')),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(20).default(2),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

const env = parsed.data;

const config = Object.freeze({
  env: env.NODE_ENV,
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  mongoUri: env.MONGO_URI,
  jwt: { secret: env.JWT_SECRET, expiresIn: env.JWT_EXPIRES_IN },
  bcryptRounds: env.BCRYPT_ROUNDS,
  pageSize: env.PAGINATION_LIMIT,
  clientOrigins: env.CLIENT_ORIGIN
    ? env.CLIENT_ORIGIN.split(',').map((s) => s.trim())
    : [],
  cookieSameSite: env.COOKIE_SAMESITE,
  trustProxy: env.TRUST_PROXY,
  rateLimitEnabled: env.RATE_LIMIT_ENABLED,
  logLevel: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  pricing: {
    currency: env.CURRENCY.toUpperCase(),
    taxRate: env.TAX_RATE,
    freeShippingThreshold: env.FREE_SHIPPING_THRESHOLD,
    shippingFlatFee: env.SHIPPING_FLAT_FEE,
    maxQtyPerItem: env.MAX_QTY_PER_ITEM,
  },
  reservation: {
    ttlMinutes: env.RESERVATION_TTL_MINUTES,
    sweepSeconds: env.RESERVATION_SWEEP_SECONDS,
  },
  paypal: {
    clientId: env.PAYPAL_CLIENT_ID,
    secret: env.PAYPAL_APP_SECRET,
    apiUrl: env.PAYPAL_API_URL,
    webhookId: env.PAYPAL_WEBHOOK_ID,
  },
  uploads: {
    cloudinaryUrl: env.CLOUDINARY_URL,
    cloudinaryFolder: env.CLOUDINARY_FOLDER,
    dir: path.resolve(env.UPLOADS_DIR),
    maxBytes: Math.round(env.MAX_UPLOAD_MB * 1024 * 1024),
  },
});

export default config;
