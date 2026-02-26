/**
 * Payment Service: interface for initiating external gateway payments
 * and confirming cash (cash drawer).
 * Session is only marked paid for cash here; for card/QR, the webhook marks session paid.
 * @see docs/ai/design/feature-payment-api-for-session.md
 */

const {
  isValidMethod,
  isGatewayMethod,
  isCashMethod
} = require('./payments/paymentServiceInterface');
const CashDrawerService = require('./CashDrawerService');
const SepayAdapter = require('./payments/SepayAdapter');

/**
 * Normalize session bill amount to number (Session.bill.amount may be Decimal128).
 * @param {import('mongoose').Document} session
 * @returns {number}
 */
function getBillAmount(session) {
  const a = session?.bill?.amount;
  if (a == null) return 0;
  if (typeof a === 'number' && !Number.isNaN(a)) return a;
  return Number(String(a)) || 0;
}

/**
 * Initiate gateway payment (card/QR). Returns payment URL; does NOT mark session paid.
 * @param {import('mongoose').Document} session - Session document (must have session_id, bill.amount, bill.currency)
 * @param {string} method - Payment method (must be gateway: card, qr, etc.)
 * @param {Object} [payment_data={}]
 * @param {string} [returnUrl] - Optional client return URL
 * @param {string} [notifyUrl] - Optional webhook URL
 * @returns {Promise<{ payment_url: string, session_id: string, provider: string }>}
 * @throws {Error} If method invalid, not gateway, or payment gateway is not configured
 */
async function initiate(session, method, payment_data = {}, returnUrl, notifyUrl) {
  if (!isValidMethod(method)) {
    throw new Error('Invalid or missing payment method');
  }
  if (!isGatewayMethod(method)) {
    throw new Error('Initiate only applies to gateway methods (card, qr, etc.)');
  }

  const amount = getBillAmount(session);
  if (amount <= 0) {
    throw new Error('Session bill amount must be greater than zero to initiate payment');
  }

  const sessionId = session.session_id || session._id?.toString();
  if (!sessionId) {
    throw new Error('Session has no session_id');
  }

  // Client IP is optional and may be provided via payment_data if the caller wishes.
  const clientIp = payment_data?.client_ip || payment_data?.ip;

  const paymentUrl = await SepayAdapter.buildCheckoutUrl({
    sessionId,
    amount,
    method,
    clientIp,
    returnUrl,
    notifyUrl
  });

  return {
    payment_url: paymentUrl,
    session_id: sessionId,
    provider: 'sepay'
  };
}

/**
 * Confirm cash payment (cash drawer). Validates payment_data.cash_drawer_confirmed; does not persist.
 * Controller uses return value to set session.bill.receipt and session.bill.status = 'paid'.
 * @param {import('mongoose').Document} session - Session document (for consistency; amount not re-validated here)
 * @param {string} method - Must be 'cash'
 * @param {Object} [payment_data={}]
 * @returns {{ success: boolean, transaction_id: string, confirmed_by?: string }}
 * @throws {Error} If method is not cash or cash_drawer_confirmed is not true
 */
function confirmCash(session, method, payment_data = {}) {
  if (!isValidMethod(method)) {
    throw new Error('Invalid or missing payment method');
  }
  if (!isCashMethod(method)) {
    throw new Error('Confirm cash only applies to method=cash');
  }

  return CashDrawerService.validateAndConfirm(method, payment_data);
}

module.exports = {
  initiate,
  confirmCash,
  getBillAmount
};
