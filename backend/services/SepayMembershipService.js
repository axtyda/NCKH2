const Payment = require("../models/Payment");
const Wallet = require("../models/Wallet");
const WalletPaymentMethod = require("../models/WalletPaymentMethod");
const Membership = require("../models/Membership");
const SepayAdapter = require("./payments/SepayAdapter");

/**
 * Membership-focused SePay integration.
 *
 * Responsibilities:
 * - Create Payment records for membership purchases/renewals
 * - Build SePay checkout URLs for membership payments
 * - Map SePay webhooks into Payment + membership updates (used by controllers)
 */

/**
 * Create a Payment document for a membership and build checkout URL.
 *
 * @param {Object} params
 * @param {string} params.userId - User.user_id
 * @param {import("mongoose").Types.ObjectId} params.membershipId - Membership _id
 * @param {number} params.amount - Amount in smallest currency unit (e.g. VND as integer)
 * @param {string} params.currency - "VND" | "USD"
 * @param {"one_time" | "renewal"} [params.type]
 * @param {import("mongoose").Types.ObjectId} [params.walletPaymentMethodId]
 * @param {boolean} [params.savePaymentMethod]
 * @param {string} [params.returnUrl]
 * @param {string} [params.notifyUrl]
 * @returns {Promise<{ payment: import("mongoose").Document, payment_url: string }>}
 */
async function createMembershipPayment({
  userId,
  membershipId,
  amount,
  currency,
  type = "one_time",
  walletPaymentMethodId,
  savePaymentMethod = false,
  returnUrl,
  notifyUrl,
}) {
  if (!SepayAdapter.isConfigured()) {
    throw new Error("SePay gateway is not configured");
  }

  if (!(amount > 0)) {
    throw new Error("Amount must be greater than zero for SePay membership payment");
  }

  const membership = await Membership.findById(membershipId);
  if (!membership) {
    throw new Error("Membership plan not found");
  }

  let walletPaymentMethod = null;
  if (walletPaymentMethodId) {
    walletPaymentMethod = await WalletPaymentMethod.findById(
      walletPaymentMethodId
    );
    if (!walletPaymentMethod) {
      throw new Error("Wallet payment method not found");
    }
  }

  const payment = new Payment({
    user_id: userId,
    membership_plan: membership._id,
    amount,
    currency,
    type,
    status: "pending",
    provider: "sepay",
    wallet_payment_method: walletPaymentMethod
      ? walletPaymentMethod._id
      : undefined,
    save_payment_method: Boolean(savePaymentMethod),
  });

  await payment.save();

  const paymentUrl = await SepayAdapter.buildCheckoutUrl({
    sessionId: payment.payment_id,
    amount,
    method: "card",
    clientIp: undefined,
    returnUrl,
    notifyUrl,
  });

  return { payment, payment_url: paymentUrl };
}

module.exports = {
  createMembershipPayment,
};

