// Same-origin by default (Vite dev proxy / Express serves the build).
// Set VITE_API_URL for a split deploy (e.g. https://api.example.com).
export const BASE_URL = import.meta.env.VITE_API_URL ?? '';
export const PRODUCTS_URL = '/api/products';
export const USERS_URL = '/api/users';
export const ORDERS_URL = '/api/orders';
export const PAYPAL_URL = '/api/config/paypal';
