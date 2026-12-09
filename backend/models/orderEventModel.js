import mongoose from 'mongoose';

// Append-only audit log of order state changes. Documents are never updated
// or deleted by the application.
const orderEventSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    from: { type: String, default: null },
    to: { type: String, required: true },
    actor: {
      type: { type: String, enum: ['user', 'admin', 'system'], required: true },
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      label: { type: String },
    },
    reason: { type: String, maxlength: 200 },
    requestId: { type: String },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

orderEventSchema.index({ order: 1, createdAt: 1 });

const blockMutation = function blockMutation() {
  throw new Error('Order events are append-only');
};
for (const op of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'replaceOne',
]) {
  orderEventSchema.pre(op, function guard(next) {
    if (this.getOptions?.().allowAuditMutation) return next();
    blockMutation();
  });
}

const OrderEvent = mongoose.model('OrderEvent', orderEventSchema);
export default OrderEvent;
