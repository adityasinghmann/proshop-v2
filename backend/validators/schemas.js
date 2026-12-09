import { z } from 'zod';
import config from '../config/env.js';
import { isObjectId } from '../middleware/checkObjectId.js';

export const objectId = z
  .string()
  .refine(isObjectId, { message: 'Invalid id' });

export const idParams = z.object({ id: objectId });

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// ---- users ---------------------------------------------------------------
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(254);

export const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const name = z.string().trim().min(1, 'Name is required').max(80);

export const registerBody = z.object({ name, email, password });
export const loginBody = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(200),
});
export const updateProfileBody = z.object({
  name: name.optional(),
  email: email.optional(),
  password: z.union([password, z.literal('')]).optional(),
});
export const adminUpdateUserBody = z.object({
  name: name.optional(),
  email: email.optional(),
  isAdmin: z.boolean().optional(),
});

// ---- products ------------------------------------------------------------
export const productListQuery = z.object({
  keyword: z.string().trim().max(64).optional().default(''),
  pageNumber: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const updateProductBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    price: z.coerce.number().min(0).max(100_000).multipleOf(0.01),
    description: z.string().trim().min(1).max(5000),
    image: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v.startsWith('/') || /^https:\/\//.test(v), {
        message: 'Image must be a site path or an https URL',
      }),
    brand: z.string().trim().min(1).max(60),
    category: z.string().trim().min(1).max(60),
    countInStock: z.coerce.number().int().min(0).max(1_000_000),
  })
  .partial();

export const reviewBody = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(1, 'Comment is required').max(1000),
});

// ---- orders --------------------------------------------------------------
export const PAYMENT_METHODS = ['PayPal', 'CashOnDelivery'];

export const createOrderBody = z.object({
  orderItems: z
    .array(
      z
        .object({
          _id: objectId.optional(),
          product: objectId.optional(),
          qty: z.coerce
            .number()
            .int('Quantity must be a whole number')
            .min(1, 'Quantity must be at least 1')
            .max(config.pricing.maxQtyPerItem),
        })
        .refine((i) => i._id || i.product, {
          message: 'Product id is required',
        })
        .transform((i) => ({ product: i.product ?? i._id, qty: i.qty }))
    )
    .min(1, 'No order items')
    .max(50),
  shippingAddress: z.object({
    address: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(100),
    postalCode: z.string().trim().min(1).max(20),
    country: z.string().trim().min(1).max(60),
  }),
  paymentMethod: z.enum(PAYMENT_METHODS),
});

export const orderListQuery = paginationQuery.extend({
  status: z
    .enum(['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'])
    .optional(),
});

export const orderStatusBody = z.object({
  status: z.enum(['shipped', 'delivered', 'cancelled', 'refunded']),
  reason: z.string().trim().max(200).optional(),
});

export const cancelOrderBody = z
  .object({ reason: z.string().trim().max(200).optional() })
  .optional();

export const analyticsQuery = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const payOrderBody = z
  .object({
    paypalOrderId: z.string().trim().min(1).max(64).optional(),
    // legacy client sent the PayPal order as { id, ... }
    id: z.string().trim().min(1).max(64).optional(),
  })
  .refine((b) => b.paypalOrderId || b.id, {
    message: 'paypalOrderId is required',
  })
  .transform((b) => ({ paypalOrderId: b.paypalOrderId ?? b.id }));
