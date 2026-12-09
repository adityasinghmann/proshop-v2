import request from 'supertest';
import User from '../models/userModel.js';
import Product from '../models/productModel.js';
import { createApp } from '../app.js';

export const app = createApp();

let seq = 0;

export async function createUser({
  isAdmin = false,
  password = 'Passw0rd!x',
  ...rest
} = {}) {
  seq += 1;
  const user = await User.create({
    name: rest.name ?? `User ${seq}`,
    email: rest.email ?? `user${seq}-${Date.now()}@test.dev`,
    password,
    isAdmin,
  });
  return { user, password };
}

/** Returns a supertest agent that carries the auth cookie. */
export async function login(user, password = 'Passw0rd!x') {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/users/auth')
    .send({ email: user.email, password });
  if (res.status !== 200)
    throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export async function createProduct(overrides = {}) {
  const owner =
    overrides.user ?? (await createUser({ isAdmin: true })).user._id;
  return Product.create({
    name: 'Test Board',
    image: '/images/test.svg',
    brand: 'Kartel',
    category: 'Keyboards',
    description: 'A test keyboard',
    price: 50,
    countInStock: 10,
    ...overrides,
    user: owner,
  });
}

export const shippingAddress = {
  address: '1 Test St',
  city: 'Testville',
  postalCode: '12345',
  country: 'India',
};

export const orderBody = (product, qty = 1, paymentMethod = 'PayPal') => ({
  orderItems: [{ _id: String(product._id), qty }],
  shippingAddress,
  paymentMethod,
});

/** Builds a fake captured PayPal order payload. */
export const paypalCompleted = ({
  id = 'PAYPAL-1',
  orderId,
  value,
  currency = 'USD',
  captureId = `CAP-${id}`,
}) => ({
  id,
  status: 'COMPLETED',
  payer: { email_address: 'buyer@paypal.test' },
  purchase_units: [
    {
      custom_id: String(orderId),
      amount: { currency_code: currency, value },
      payments: {
        captures: [
          {
            id: captureId,
            status: 'COMPLETED',
            custom_id: String(orderId),
            amount: { currency_code: currency, value },
            update_time: new Date().toISOString(),
          },
        ],
      },
    },
  ],
});
