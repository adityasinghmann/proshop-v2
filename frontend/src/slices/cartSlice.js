import { createSlice } from '@reduxjs/toolkit';
import { updateCart } from '../utils/cartUtils';

const emptyCart = () => ({
  cartItems: [],
  shippingAddress: {},
  paymentMethod: 'PayPal',
});

const loadCart = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('cart'));
    return saved && Array.isArray(saved.cartItems) ? saved : emptyCart();
  } catch {
    return emptyCart();
  }
};

const initialState = loadCart();

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart: (state, action) => {
      // NOTE: we don't need user, rating, numReviews or reviews
      // in the cart
      const {
        _id,
        name,
        image,
        price,
        countInStock,
        qty,
      } = action.payload;
      const item = { _id, name, image, price, countInStock, qty };

      const existItem = state.cartItems.find((x) => x._id === item._id);

      if (existItem) {
        state.cartItems = state.cartItems.map((x) =>
          x._id === existItem._id ? item : x
        );
      } else {
        state.cartItems = [...state.cartItems, item];
      }

      return updateCart(state, item);
    },
    removeFromCart: (state, action) => {
      state.cartItems = state.cartItems.filter((x) => x._id !== action.payload);
      return updateCart(state);
    },
    saveShippingAddress: (state, action) => {
      state.shippingAddress = action.payload;
      localStorage.setItem('cart', JSON.stringify(state));
    },
    savePaymentMethod: (state, action) => {
      state.paymentMethod = action.payload;
      localStorage.setItem('cart', JSON.stringify(state));
    },
    clearCartItems: (state) => {
      state.cartItems = [];
      localStorage.setItem('cart', JSON.stringify(state));
    },
    // NOTE: here we need to reset state for when a user logs out so the next
    // user doesn't inherit the previous users cart and shipping
    resetCart: () => {
      localStorage.removeItem('cart');
      return emptyCart();
    },
  },
});

export const {
  addToCart,
  removeFromCart,
  saveShippingAddress,
  savePaymentMethod,
  clearCartItems,
  resetCart,
} = cartSlice.actions;

export default cartSlice.reducer;
