import { apiSlice } from './apiSlice';
import { ORDERS_URL, PAYPAL_URL } from '../constants';

const orderTags = (id) => [
  { type: 'Order', id },
  { type: 'Order', id: 'LIST' },
];

export const orderApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    createOrder: builder.mutation({
      query: (order) => ({ url: ORDERS_URL, method: 'POST', body: order }),
      invalidatesTags: [{ type: 'Order', id: 'LIST' }, 'Products'],
    }),
    getOrderDetails: builder.query({
      query: (id) => ({ url: `${ORDERS_URL}/${id}` }),
      providesTags: (_r, _e, id) => [{ type: 'Order', id }],
    }),
    getOrderEvents: builder.query({
      query: (id) => ({ url: `${ORDERS_URL}/${id}/events` }),
      providesTags: (_r, _e, id) => [{ type: 'Order', id }],
    }),
    createPayPalOrder: builder.mutation({
      query: (orderId) => ({
        url: `${ORDERS_URL}/${orderId}/paypal`,
        method: 'POST',
      }),
    }),
    payOrder: builder.mutation({
      query: ({ orderId, paypalOrderId }) => ({
        url: `${ORDERS_URL}/${orderId}/pay`,
        method: 'PUT',
        body: { paypalOrderId },
      }),
      invalidatesTags: (_r, _e, { orderId }) => orderTags(orderId),
    }),
    cancelOrder: builder.mutation({
      query: (orderId) => ({
        url: `${ORDERS_URL}/${orderId}/cancel`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: (_r, _e, orderId) => [...orderTags(orderId), 'Products'],
    }),
    updateOrderStatus: builder.mutation({
      query: ({ orderId, status, reason }) => ({
        url: `${ORDERS_URL}/${orderId}/status`,
        method: 'PUT',
        body: { status, ...(reason && { reason }) },
      }),
      invalidatesTags: (_r, _e, { orderId }) => [
        ...orderTags(orderId),
        'Analytics',
      ],
    }),
    getPaypalClientId: builder.query({
      query: () => ({ url: PAYPAL_URL }),
      keepUnusedDataFor: 300,
    }),
    getMyOrders: builder.query({
      query: ({ page = 1 } = {}) => ({
        url: `${ORDERS_URL}/mine`,
        params: { page },
      }),
      providesTags: [{ type: 'Order', id: 'LIST' }],
    }),
    getOrders: builder.query({
      query: ({ page = 1, status } = {}) => ({
        url: ORDERS_URL,
        params: { page, ...(status && { status }) },
      }),
      providesTags: [{ type: 'Order', id: 'LIST' }],
    }),
    getAnalytics: builder.query({
      query: (days = 30) => ({ url: '/api/admin/analytics', params: { days } }),
      providesTags: ['Analytics'],
    }),
  }),
});

export const {
  useCreateOrderMutation,
  useGetOrderDetailsQuery,
  useGetOrderEventsQuery,
  useCreatePayPalOrderMutation,
  usePayOrderMutation,
  useCancelOrderMutation,
  useUpdateOrderStatusMutation,
  useGetPaypalClientIdQuery,
  useGetMyOrdersQuery,
  useGetOrdersQuery,
  useGetAnalyticsQuery,
} = orderApiSlice;
