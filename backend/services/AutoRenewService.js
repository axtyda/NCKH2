const logger = require("../lib/logger");
const User = require("../models/User");
const Wallet = require("../models/Wallet");
const WalletPaymentMethod = require("../models/WalletPaymentMethod");
const Payment = require("../models/Payment");
const Membership = require("../models/Membership");
const { createMembershipPayment } = require("./SepayMembershipService");

async function runAutoRenewForExpiringMemberships({
  daysBefore = 3,
  limit = 50,
} = {}) {
  const now = new Date();
  const threshold = new Date(now);
  threshold.setDate(threshold.getDate() + daysBefore);

  const users = await User.find({
    "membership_plan.auto_renew_enabled": true,
    "membership_plan.status": "yes",
    "membership_plan.end_date": { $gte: now, $lte: threshold },
  }).limit(limit);

  const summary = {
    scanned_users: users.length,
    payments_created: 0,
    skipped_no_wallet: 0,
    skipped_no_method: 0,
    skipped_existing_payment: 0,
    errors: 0,
  };

  for (const user of users) {
    try {
      const wallet = await Wallet.findOne({
        user_id: user.user_id,
        auto_renew_enabled: true,
      });
      if (!wallet) {
        summary.skipped_no_wallet += 1;
        continue;
      }

      const membershipPlanId = user.membership_plan?.plan;
      if (!membershipPlanId) {
        summary.skipped_no_method += 1;
        continue;
      }

      const membership = await Membership.findById(membershipPlanId);
      if (!membership) {
        summary.skipped_no_method += 1;
        continue;
      }

      const methodId =
        user.membership_plan.wallet_payment_method ||
        wallet.default_payment_method;
      if (!methodId) {
        summary.skipped_no_method += 1;
        continue;
      }

      const method = await WalletPaymentMethod.findById(methodId);
      if (
        !method ||
        method.status !== "active" ||
        String(method.wallet) !== String(wallet._id)
      ) {
        summary.skipped_no_method += 1;
        continue;
      }

      const recentExisting = await Payment.findOne({
        user_id: user.user_id,
        membership_plan: membership._id,
        type: "renewal",
        status: { $in: ["pending", "succeeded"] },
        created_at: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      });

      if (recentExisting) {
        summary.skipped_existing_payment += 1;
        continue;
      }

      const amountNumber =
        typeof membership.stat?.price === "number"
          ? membership.stat.price
          : Number(String(membership.stat?.price || 0));

      if (!(amountNumber > 0)) {
        summary.skipped_no_method += 1;
        continue;
      }

      const { payment, payment_url } = await createMembershipPayment({
        userId: user.user_id,
        membershipId: membership._id,
        amount: Math.round(amountNumber),
        currency: "VND",
        type: "renewal",
        walletPaymentMethodId: method._id,
      });

      summary.payments_created += 1;

      logger.info("Auto-renew membership payment created", {
        user_id: user.user_id,
        membership_id: membership.membership_id,
        payment_id: payment.payment_id,
        payment_url,
      });
    } catch (err) {
      summary.errors += 1;
      logger.warn("Auto-renew processing error", {
        user_id: user.user_id,
        error: err.message,
      });
    }
  }

  return summary;
}

module.exports = {
  runAutoRenewForExpiringMemberships,
};

