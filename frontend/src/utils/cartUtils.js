// Mirrors backend/utils/calcPrices.js (integer cents). The server always
// recalculates; this is only for display.
const toCents = (n) => Math.round(Number(n) * 100);
const fromCents = (c) => (Math.round(c) / 100).toFixed(2);

export const TAX_RATE = 0.15;
export const FREE_SHIPPING_OVER = 100;
export const SHIPPING_FEE = 10;

export const calcCart = (cartItems) => {
  const items = cartItems.reduce((acc, i) => acc + toCents(i.price) * i.qty, 0);
  const shipping =
    items > toCents(FREE_SHIPPING_OVER) ? 0 : toCents(SHIPPING_FEE);
  const tax = Math.round(items * TAX_RATE);
  return {
    itemsPrice: fromCents(items),
    shippingPrice: fromCents(shipping),
    taxPrice: fromCents(tax),
    totalPrice: fromCents(items + shipping + tax),
  };
};

export const updateCart = (state) => {
  Object.assign(state, calcCart(state.cartItems));
  localStorage.setItem('cart', JSON.stringify(state));
  return state;
};

// kept for backwards compatibility with older imports
export const addDecimals = (num) => (Math.round(num * 100) / 100).toFixed(2);
