import config from '../config/env.js';
import { HttpError } from '../lib/httpError.js';
import logger from '../lib/logger.js';

const TIMEOUT_MS = 10_000;
let cachedToken = null; // { value, expiresAt }

const assertConfigured = () => {
  if (!config.paypal.clientId || !config.paypal.secret) {
    throw new HttpError(503, 'PayPal is not configured on this server');
  }
};

async function request(
  path,
  { method = 'GET', body, headers = {}, auth } = {}
) {
  const res = await fetch(`${config.paypal.apiUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body &&
        typeof body !== 'string' && { 'Content-Type': 'application/json' }),
      Authorization: auth ?? `Bearer ${await getAccessToken()}`,
      ...headers,
    },
    body: body && typeof body !== 'string' ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.warn(
      { path, status: res.status, debugId: data?.debug_id },
      'PayPal API error'
    );
    const err = new HttpError(
      res.status >= 500 ? 502 : 400,
      data?.details?.[0]?.description ||
        data?.message ||
        'PayPal request failed'
    );
    err.paypal = {
      status: res.status,
      name: data?.name,
      issue: data?.details?.[0]?.issue,
    };
    throw err;
  }
  return data;
}

async function getAccessToken() {
  assertConfigured();
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  const basic = Buffer.from(
    `${config.paypal.clientId}:${config.paypal.secret}`
  ).toString('base64');
  const data = await request('/v1/oauth2/token', {
    method: 'POST',
    auth: `Basic ${basic}`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in ?? 300) * 1000,
  };
  return cachedToken.value;
}

/** Extract the facts we trust from a captured PayPal order. */
export function summarizeCapture(paypalOrder) {
  const unit = paypalOrder?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  return {
    paypalOrderId: paypalOrder?.id,
    orderStatus: paypalOrder?.status,
    captureId: capture?.id,
    captureStatus: capture?.status,
    amount: capture?.amount?.value ?? unit?.amount?.value,
    currency: capture?.amount?.currency_code ?? unit?.amount?.currency_code,
    customId: capture?.custom_id ?? unit?.custom_id,
    payerEmail: paypalOrder?.payer?.email_address,
    updateTime: capture?.update_time ?? paypalOrder?.update_time,
  };
}

// Exposed as an object so tests can stub individual calls with vi.spyOn.
export const paypalClient = {
  isConfigured: () => Boolean(config.paypal.clientId && config.paypal.secret),

  createOrder: ({ orderId, amount, currency }) =>
    request('/v2/checkout/orders', {
      method: 'POST',
      headers: { 'PayPal-Request-Id': `create-${orderId}-${amount}` },
      body: {
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: String(orderId),
            custom_id: String(orderId),
            amount: { currency_code: currency, value: amount },
          },
        ],
      },
    }),

  getOrder: (paypalOrderId) =>
    request(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`),

  captureOrder: (paypalOrderId, idempotencyKey) =>
    request(
      `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      {
        method: 'POST',
        headers: {
          'PayPal-Request-Id': idempotencyKey,
          Prefer: 'return=representation',
        },
        body: '{}',
      }
    ),

  refundCapture: (captureId, idempotencyKey) =>
    request(`/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      method: 'POST',
      headers: {
        'PayPal-Request-Id': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: '{}',
    }),

  verifyWebhookSignature: async (headers, event) => {
    if (!config.paypal.webhookId) {
      throw new HttpError(503, 'PAYPAL_WEBHOOK_ID is not configured');
    }
    const data = await request('/v1/notifications/verify-webhook-signature', {
      method: 'POST',
      body: {
        auth_algo: headers['paypal-auth-algo'],
        cert_url: headers['paypal-cert-url'],
        transmission_id: headers['paypal-transmission-id'],
        transmission_sig: headers['paypal-transmission-sig'],
        transmission_time: headers['paypal-transmission-time'],
        webhook_id: config.paypal.webhookId,
        webhook_event: event,
      },
    });
    return data.verification_status === 'SUCCESS';
  },
};

export const __resetPayPalTokenCache = () => {
  cachedToken = null;
};
