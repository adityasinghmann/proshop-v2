import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    orderItems: [
      {
        name: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        image: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        product: {
          type: mongoose.Schema.Types.ObjectId,
          required: true,
          ref: 'Product',
        },
      },
    ],
    shippingAddress: {
      address: { type: String, required: true },
      city: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, required: true },
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: ['PayPal', 'CashOnDelivery'],
    },
    currency: { type: String, required: true, default: 'USD' },
    paypalOrderId: { type: String },
    paymentResult: {
      id: { type: String }, // PayPal order id that paid this order
      captureId: { type: String },
      status: { type: String },
      update_time: { type: String },
      email_address: { type: String },
    },
    itemsPrice: { type: Number, required: true, default: 0.0 },
    taxPrice: { type: Number, required: true, default: 0.0 },
    shippingPrice: { type: Number, required: true, default: 0.0 },
    totalPrice: { type: Number, required: true, default: 0.0 },
    // Source of truth for the order lifecycle (see services/orderStateMachine).
    // isPaid / isDelivered are kept in sync for API compatibility.
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: 'pending',
    },
    // Stock is reserved at creation; unpaid PayPal orders release it when
    // this passes (null for cash on delivery, which holds stock until shipped
    // or cancelled).
    reservationExpiresAt: { type: Date, default: null },
    stockReleased: { type: Boolean, default: false },
    shippedAt: { type: Date },
    cancelledAt: { type: Date },
    refundedAt: { type: Date },
    cancelReason: { type: String, maxlength: 200 },
    isPaid: { type: Boolean, required: true, default: false },
    paidAt: { type: Date },
    isDelivered: { type: Boolean, required: true, default: false },
    deliveredAt: { type: Date },
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index(
  { reservationExpiresAt: 1 },
  {
    partialFilterExpression: {
      status: 'pending',
      reservationExpiresAt: { $type: 'date' },
    },
  }
);
orderSchema.index({ 'paymentResult.captureId': 1 }, { sparse: true });
// A PayPal transaction can pay for at most one order, enforced by the DB so
// that two concurrent requests cannot both pass a check-then-act lookup.
orderSchema.index(
  { 'paymentResult.id': 1 },
  {
    unique: true,
    partialFilterExpression: { 'paymentResult.id': { $type: 'string' } },
  }
);
orderSchema.index(
  { paypalOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: { paypalOrderId: { $type: 'string' } },
  }
);

const Order = mongoose.model('Order', orderSchema);

export default Order;
