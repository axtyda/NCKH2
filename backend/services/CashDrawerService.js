/**
 * Cash drawer service: validates that cash payment includes physical-accountability confirmation.
 * No "record-only" cash—require payment_data.cash_drawer_confirmed (and optionally confirmed_by).
 * @see docs/ai/design/feature-payment-api-for-session.md
 */

const { isCashMethod } = require('./payments/paymentServiceInterface');

/** Key in payment_data that must be true to accept cash payment */
const CASH_DRAWER_CONFIRMED_KEY = 'cash_drawer_confirmed';

/** Optional key for audit: who confirmed (operator id or drawer session id) */
const CONFIRMED_BY_KEY = 'confirmed_by';

/**
 * Validates cash payment_data. Throws if method is not cash or confirmation is missing.
 * @param {string} method - Payment method (must be 'cash')
 * @param {Object} [payment_data={}] - Request body payment_data
 * @throws {Error} If method is not cash or cash_drawer_confirmed is not true
 * @returns {{ success: true, transaction_id: string, confirmed_by?: string }}
 */
function validateAndConfirm(method, payment_data = {}) {
  if (!isCashMethod(method)) {
    throw new Error('Cash drawer validation only applies to method=cash');
  }

  const confirmed = payment_data[CASH_DRAWER_CONFIRMED_KEY];
  if (confirmed !== true) {
    throw new Error('Cash payment requires payment_data.cash_drawer_confirmed to be true (physical accountability)');
  }

  const transaction_id = `TXN-${Date.now()}`;
  const result = { success: true, transaction_id };

  const confirmedBy = payment_data[CONFIRMED_BY_KEY];
  if (confirmedBy != null && String(confirmedBy).trim() !== '') {
    result.confirmed_by = String(confirmedBy).trim();
  }

  return result;
}

/**
 * Check if payment_data has cash drawer confirmation (without throwing).
 * @param {Object} [payment_data={}]
 * @returns {boolean}
 */
function hasCashDrawerConfirmation(payment_data = {}) {
  return payment_data[CASH_DRAWER_CONFIRMED_KEY] === true;
}

module.exports = {
  validateAndConfirm,
  hasCashDrawerConfirmation,
  CASH_DRAWER_CONFIRMED_KEY,
  CONFIRMED_BY_KEY
};
