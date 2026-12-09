import mongoose from 'mongoose';

// Idempotency ledger for incoming webhooks: one document per provider event.
const webhookEventSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true },
    eventId: { type: String, required: true },
    type: { type: String, required: true },
    outcome: { type: String },
    processedAt: { type: Date },
  },
  { timestamps: true, versionKey: false }
);

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
export default WebhookEvent;
