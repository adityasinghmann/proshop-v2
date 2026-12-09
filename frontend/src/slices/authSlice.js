import { createSlice } from '@reduxjs/toolkit';

const loadUser = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo')) || null;
  } catch {
    return null;
  }
};

const initialState = { userInfo: loadUser() };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action) => {
      state.userInfo = action.payload;
      localStorage.setItem('userInfo', JSON.stringify(action.payload));
      // mirror the server cookie lifetime (7 days) so stale sessions log out
      localStorage.setItem(
        'expirationTime',
        String(Date.now() + 7 * 24 * 3600 * 1000)
      );
    },
    logout: (state) => {
      state.userInfo = null;
      // NOTE: here we need to also remove the cart from storage so the next
      // logged in user doesn't inherit the previous users cart and shipping
      localStorage.clear();
    },
  },
});

export const { setCredentials, logout } = authSlice.actions;

export default authSlice.reducer;
