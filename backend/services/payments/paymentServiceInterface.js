/**
 * Payment service interface and result shapes.
 * Used by PaymentService, SessionController, and webhook handler.
 * @see docs/ai/design/feature-payment-api-for-session.md
 */

/** Allowed payment methods (allowlist for session payment API) */
const PAYMENT_METHODS = Object.freeze([
  'card',
  'cash',
  'qr',
  'nfc',
  'visa',
  'local_bank'
]);

/** Methods that use an external payment gateway: initiate returns payment_url; session marked paid via webhook */
const GATEWAY_METHODS = Object.freeze(['card', 'qr', 'nfc', 'visa', 'local_bank']);

/** Method that uses cash drawer: must send payment_data.cash_drawer_confirmed; session marked paid in controller */
const CASH_METHOD = 'cash';

/**
 * Result of PaymentService.initiate() for card/QR (gateway).
 * Client redirects user to payment_url; session is NOT marked paid until webhook.
 * @typedef {Object} InitiateResult
 * @property {string} payment_url - URL for client to redirect user (e.g. hosted payment page)
 * @property {string} session_id - Session identifier (for client reference)
 * @property {string} [provider] - Payment provider identifier
 */
// (No runtime shape export; use JSDoc for type guidance.)

/**
 * Result of PaymentService.confirmCash() when cash drawer confirmation is valid.
 * Controller uses this to set session.bill.receipt and session.bill.status = 'paid'.
 * @typedef {Object} ConfirmCashResult
 * @property {boolean} success - true when cash drawer confirmation accepted
 * @property {string} transaction_id - Unique id for this cash transaction (e.g. TXN-{timestamp})
 * @property {string} [confirmed_by] - Optional operator/drawer id from payment_data
 */
// (No runtime shape export.)

/**
 * Result from gateway webhook or from initiate failure.
 * Used by webhook handler to set session.bill.receipt and by controller for error handling.
 * @typedef {Object} GatewayPaymentResult
 * @property {boolean} success - true if gateway confirmed payment
 * @property {string} [transaction_id] - Our or gateway transaction id
 * @property {string} [gateway_transaction_id] - Gateway's transaction id (provider-specific)
 * @property {string} [gateway_status] - Gateway response code (e.g. '00' for success)
 * @property {object} [gateway_response] - Sanitized gateway payload for audit (no secrets)
 * @property {string} [provider] - Payment provider identifier
 */
// (No runtime shape export.)

/**
 * Validates that method is in the allowlist.
 * @param {string} method - Payment method from request body
 * @returns {boolean}
 */
function isValidMethod(method) {
  return typeof method === 'string' && PAYMENT_METHODS.includes(method);
}

/**
 * True if method uses gateway (initiate flow); false for cash.
 * @param {string} method
 * @returns {boolean}
 */
function isGatewayMethod(method) {
  return GATEWAY_METHODS.includes(method);
}

/**
 * True if method is cash (cash drawer flow).
 * @param {string} method
 * @returns {boolean}
 */
function isCashMethod(method) {
  return method === CASH_METHOD;
}

module.exports = {
  PAYMENT_METHODS,
  GATEWAY_METHODS,
  CASH_METHOD,
  isValidMethod,
  isGatewayMethod,
  isCashMethod
};
