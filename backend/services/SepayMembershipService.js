const crypto = require("crypto");
const Payment = require("../models/Payment");
const Wallet = require("../models/Wallet");
const WalletPaymentMethod = require("../models/WalletPaymentMethod");
const Membership = require("../models/Membership");
const SepayAdapter = require("./payments/SepayAdapter");
const configService = require("../services/configService");
const { appendUrlQueryParam } = require("../lib/appendUrlQueryParam");
const {
  isAllowedMobileDeepLinkBase,
  normalizeMobileDeepLinkBase,
} = require("../lib/safeMobileDeepLinkBase");
const { GATEWAY_METHODS } = require("./payments/paymentServiceInterface");

/**
 * Membership-focused SePay integration.
 *
 * Responsibilities:
 * - Create Payment records for membership purchases/renewals
 * - Build SePay checkout URLs for membership payments (with membership-specific
 *   order_description and custom_data, not "Parking session" / session_id)
 * - Map SePay webhooks into Payment + membership updates (used by controllers)
 *
 * Checkout copy: we pass orderDescription "Membership: {plan name}" and customData
 * { payment_id, payment_type: "membership", membership_plan_id } to SepayAdapter
 * so the gateway and webhook handler treat this as a membership payment.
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
 * @param {string} [params.mobileDeepLinkBase] - Client linking prefix for /sepay/result (Expo dev URL)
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
  mobileDeepLinkBase,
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

  if (mobileDeepLinkBase && isAllowedMobileDeepLinkBase(mobileDeepLinkBase)) {
    payment.mobile_deep_link_base = normalizeMobileDeepLinkBase(mobileDeepLinkBase);
  }

  payment.sepay_return_token = crypto.randomBytes(16).toString("hex");

  await payment.save();

  // Payment method for membership checkout: config (membership_payment_method) or default qr.
  const configuredMethod = (configService.get("membership_payment_method") || "qr").toLowerCase();
  const method = GATEWAY_METHODS.includes(configuredMethod) ? configuredMethod : "qr";

  // Mirror SepayAdapter.buildCheckoutFormFields baseReturn, then attach sepay_rt so /sepay/result
  // can load this payment even when SePay omits order_invoice_number on the redirect.
  const baseReturn =
    returnUrl ||
    configService.get("sepay_return_url") ||
    (process.env.BASE_URL
      ? `${process.env.BASE_URL.replace(/\/+$/, "")}/sepay/result`
      : "https://example.com");
  const returnUrlForSepay = appendUrlQueryParam(
    baseReturn,
    "sepay_rt",
    payment.sepay_return_token
  );

  // Resolve SePay payment page URL server-side so the app can open it directly
  // (avoids in-app browser not following redirect after form POST).
  // Use membership-specific description and custom_data (not "Parking session" / session_id).
  const paymentUrl = await SepayAdapter.getCheckoutRedirectUrl({
    sessionId: payment.payment_id,
    amount,
    method,
    returnUrl: returnUrlForSepay,
    notifyUrl,
    orderDescription: `Membership: ${membership.name || 'Plan'}`,
    customData: {
      payment_id: payment.payment_id,
      payment_type: "membership",
      membership_plan_id: String(membership._id),
    },
  });

  return { payment, payment_url: paymentUrl };
}

module.exports = {
  createMembershipPayment,
};

