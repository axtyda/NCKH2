/**
 * SePay Adapter
 *
 * Thin wrapper around SePay's payment gateway NodeJS SDK (sepay-pg-node).
 * Responsibilities:
 * - Check whether SePay is configured
 * - Build a kiosk-friendly checkout URL for initiate (card/QR)
 * - Verify webhook/IPN callbacks and normalize results
 *
 * IPN verification (per SePay docs: developer.sepay.vn/en/cong-thanh-toan/IPN):
 * - When auth type = SECRET_KEY, SePay sends X-Secret-Key header
 * - We verify it using constant-time comparison to prevent timing attacks
 */

const crypto = require('crypto');
const logger = require('../../lib/logger');
const { SePayPgClient } = require('sepay-pg-node');

let cachedClient = null;

const configService = require('../../services/configService');

/**
 * True when SePay configuration appears present in config.
 * Does NOT validate that credentials are correct, only that they exist.
 */
function isConfigured() {
  const merchantId = configService.get('sepay_merchant_id');
  const secretKey = configService.get('sepay_secret_key');
  return Boolean(merchantId && secretKey);
}

function getEnv() {
  const explicitEnv = process.env.SEPAY_ENV && process.env.SEPAY_ENV.toLowerCase();
  if (explicitEnv === 'sandbox' || explicitEnv === 'production') {
    return explicitEnv;
  }
  const baseUrl = (configService.get('sepay_base_url') || '').toLowerCase();
  if (baseUrl.includes('sandbox')) return 'sandbox';
  return 'production';
}

function getClient() {
  if (!isConfigured()) {
    throw new Error('SePay gateway is not configured');
  }
  if (cachedClient) return cachedClient;

  const env = getEnv();
  const merchantId = configService.get('sepay_merchant_id');
  const secretKey = configService.get('sepay_secret_key');

  cachedClient = new SePayPgClient({
    env,
    merchant_id: merchantId,
    secret_key: secretKey
  });

  return cachedClient;
}

function mapMethodToPaymentMethod(method) {
  const m = (method || '').toLowerCase();
  if (m === 'card' || m === 'visa') return 'CARD';
  if (m === 'local_bank' || m === 'bank' || m === 'bank_transfer') return 'BANK_TRANSFER';
  if (m === 'qr' || m === 'nfc') return 'NAPAS_BANK_TRANSFER';
  return 'CARD';
}

/**
 * Build a SePay checkout/payment URL for a session.
 *
 * We return a backend URL that renders an auto-submitting HTML form
 * which posts to SePay's checkout endpoint with the correct fields.
 *
 * @param {Object} params
 * @param {string} params.sessionId - Our session identifier
 * @param {number} params.amount - Amount (VND)
 * @param {string} [params.method] - Payment method (card/qr/etc.)
 * @param {string} [params.clientIp] - Optional client IP address (unused for now)
 * @param {string} [params.returnUrl] - Browser return URL after payment
 * @param {string} [params.notifyUrl] - Webhook/IPN URL (passed via custom_data)
 * @returns {Promise<string>} payment_url
 */
async function buildCheckoutUrl({
  sessionId,
  amount,
  method,
  clientIp, // currently unused
  returnUrl,
  notifyUrl
}) {
  if (!isConfigured()) {
    throw new Error('SePay gateway is not configured');
  }

  if (!sessionId) {
    throw new Error('Missing sessionId for SePay checkout');
  }

  if (!(amount > 0)) {
    throw new Error('Amount must be greater than zero for SePay checkout');
  }

  // We route kiosks/clients through our own redirect endpoint which
  // generates the SePay form and auto-submits it.
  const baseUrl = (process.env.BASE_URL || '').replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('returnUrl', returnUrl || '');
  if (notifyUrl) params.set('notifyUrl', notifyUrl);
  if (method) params.set('method', method);
  params.set('amount', String(Math.round(amount)));

  const relative = `/api/payments/sepay/checkout/${encodeURIComponent(sessionId)}?${params.toString()}`;
  return baseUrl ? `${baseUrl}${relative}` : relative;
}

/**
 * Generate checkout form data for a session.
 * Used by the HTML redirect route.
 */
function buildCheckoutFormFields({ sessionId, amount, method, returnUrl, notifyUrl }) {
  const client = getClient();

  const checkoutURL = client.checkout.initCheckoutUrl();
  const payment_method = mapMethodToPaymentMethod(method);

  // Ensure SePay receives non-empty, valid URLs
  const baseReturn =
    returnUrl ||
    configService.get('sepay_return_url') ||
    (process.env.BASE_URL ? `${process.env.BASE_URL.replace(/\/+$/, '')}/sepay/result` : 'https://example.com');

  const fields = client.checkout.initOneTimePaymentFields({
    operation: 'PURCHASE',
    payment_method,
    order_invoice_number: sessionId,
    order_amount: String(Math.round(amount)),
    currency: 'VND',
    order_description: `Parking session ${sessionId}`,
    success_url: baseReturn,
    error_url: baseReturn,
    cancel_url: baseReturn,
    custom_data: JSON.stringify({
      session_id: sessionId,
      notify_url: notifyUrl || '',
      env: getEnv()
    })
  });

  // Temporary debug log to inspect what we send to SePay.
  // Remove or downgrade once sandbox integration is verified.
  // eslint-disable-next-line no-console
  console.log('SePay checkout init', {
    checkoutURL,
    fields
  });

  return { checkoutURL, fields };
}

/**
 * Verify X-Secret-Key header (SePay IPN auth when auth type = SECRET_KEY).
 * Uses constant-time comparison to prevent timing attacks.
 */
function verifyIpnSecretKey(headers) {
  const received = headers && (headers['x-secret-key'] || headers['X-Secret-Key']);
  const expected = configService.get('sepay_webhook_secret') || configService.get('sepay_secret_key');
  if (!expected) {
    throw new Error('Webhook secret not configured (set SEPAY_SECRET_KEY or SEPAY_WEBHOOK_SECRET)');
  }
  if (!received || typeof received !== 'string') {
    throw new Error('Missing or invalid X-Secret-Key header');
  }
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(received, 'utf8');
  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    throw new Error('Invalid X-Secret-Key');
  }
}

/**
 * Verify SePay webhook/IPN callback and normalize to GatewayPaymentResult.
 *
 * Per SePay IPN doc (developer.sepay.vn/en/cong-thanh-toan/IPN): when auth type = SECRET_KEY,
 * SePay sends X-Secret-Key header. We verify it before processing.
 *
 * @param {Object} payload - Parsed request body from SePay
 * @param {Object} headers - Request headers (X-Secret-Key for IPN auth)
 * @returns {Promise<{ success, session_id?, amount?, transaction_id?, gateway_transaction_id?, gateway_status?, gateway_response? }>}
 */
async function verifyWebhook(payload, headers) {
  if (!isConfigured()) {
    throw new Error('SePay gateway is not configured');
  }

  verifyIpnSecretKey(headers);

  const body = payload && typeof payload === 'object' ? payload : {};

  // SePay order-level info
  const order = body.order || {};
  const tx = body.transaction || {};

  // Our reference is the order_invoice_number we sent (session_id)
  const session_id =
    order.order_invoice_number ||
    (order.custom_data && safeParseJson(order.custom_data)?.session_id);

  // Prefer transaction_amount, fall back to order_amount
  const rawAmount =
    tx.transaction_amount != null
      ? tx.transaction_amount
      : order.order_amount != null
      ? order.order_amount
      : undefined;
  const amount = rawAmount != null ? Number(rawAmount) : undefined;

  const orderStatus = order.order_status;
  const txStatus = tx.transaction_status;

  const status = txStatus || orderStatus;

  const success =
    status === 'CAPTURED' ||
    status === 'APPROVED' ||
    status === 'COMPLETED' ||
    status === 'SUCCESS' ||
    status === 'PAID';

  const gateway_transaction_id =
    tx.transaction_id ||
    order.order_id ||
    tx.id ||
    order.id ||
    undefined;

  const transaction_id = gateway_transaction_id || session_id || undefined;

  return {
    success,
    session_id,
    amount,
    transaction_id,
    gateway_transaction_id,
    gateway_status: status,
    gateway_response: body
  };
}

function safeParseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = {
  isConfigured,
  buildCheckoutUrl,
  buildCheckoutFormFields,
  verifyWebhook
};


