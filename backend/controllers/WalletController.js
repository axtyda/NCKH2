const User = require("../models/User");
const Membership = require("../models/Membership");
const Wallet = require("../models/Wallet");
const WalletPaymentMethod = require("../models/WalletPaymentMethod");
const {
  getOrCreateWalletForUser,
  listPaymentMethods,
  addPaymentMethod,
  markMethodInactive,
} = require("../services/WalletService");

exports.getWallet = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const userId = req.user.id;
    const wallet = await getOrCreateWalletForUser(userId);
    const methods = await listPaymentMethods(wallet._id);

    return res.status(200).json({
      success: true,
      data: {
        wallet: {
          wallet_id: wallet.wallet_id,
          auto_renew_enabled: wallet.auto_renew_enabled,
          auto_renew_membership: wallet.auto_renew_membership,
          default_payment_method: wallet.default_payment_method,
        },
        payment_methods: methods.map((m) => ({
          id: m._id,
          provider: m.provider,
          label: m.label,
          status: m.status,
        })),
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

exports.createPaymentMethod = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const { provider_payment_method_id, label, provider } = req.body || {};
    if (!provider_payment_method_id) {
      return res.status(400).json({
        success: false,
        message: "provider_payment_method_id is required",
      });
    }

    const userId = req.user.id;
    const wallet = await getOrCreateWalletForUser(userId);

    const method = await addPaymentMethod({
      wallet,
      provider,
      providerPaymentMethodId: provider_payment_method_id,
      label,
    });

    return res.status(201).json({
      success: true,
      data: {
        id: method._id,
        provider: method.provider,
        label: method.label,
        status: method.status,
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

exports.deletePaymentMethod = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const userId = req.user.id;
    const wallet = await getOrCreateWalletForUser(userId);

    const method = await WalletPaymentMethod.findById(req.params.id);
    if (!method || String(method.wallet) !== String(wallet._id)) {
      return res.status(404).json({
        success: false,
        message: "Payment method not found",
      });
    }

    const user = await User.findOne({ user_id: userId });

    const isDefault =
      wallet.default_payment_method &&
      String(wallet.default_payment_method) === String(method._id);
    const isUsedForAutoRenew =
      user &&
      user.membership_plan &&
      user.membership_plan.auto_renew_enabled &&
      user.membership_plan.wallet_payment_method &&
      String(user.membership_plan.wallet_payment_method) === String(method._id);

    if (isDefault || isUsedForAutoRenew) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot remove a payment method that is default or currently used for auto-renew. Please update auto-renew and default method first.",
      });
    }

    await markMethodInactive(method);

    return res.status(200).json({
      success: true,
      message: "Payment method deactivated",
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

exports.updateAutoRenew = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const { enabled, membershipId, paymentMethodId } = req.body || {};
    const userId = req.user.id;

    const user = await User.findOne({ user_id: userId });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const wallet = await getOrCreateWalletForUser(userId);

    if (!enabled) {
      wallet.auto_renew_enabled = false;
      wallet.auto_renew_membership = undefined;

      if (user.membership_plan) {
        user.membership_plan.auto_renew_enabled = false;
        user.membership_plan.wallet_payment_method = undefined;
      }

      await wallet.save();
      await user.save();

      return res.status(200).json({
        success: true,
        data: {
          auto_renew_enabled: false,
        },
      });
    }

    const membership =
      (membershipId &&
        (await Membership.findOne({
          $or: [{ _id: membershipId }, { membership_id: membershipId }],
        }))) ||
      (user.membership_plan && user.membership_plan.plan
        ? await Membership.findById(user.membership_plan.plan)
        : null);

    if (!membership) {
      return res.status(400).json({
        success: false,
        message: "Membership to auto-renew not found",
      });
    }

    const method = await WalletPaymentMethod.findById(paymentMethodId);
    if (
      !method ||
      String(method.wallet) !== String(wallet._id) ||
      method.status !== "active"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment method is invalid or not active",
      });
    }

    wallet.auto_renew_enabled = true;
    wallet.auto_renew_membership = membership._id;
    if (!wallet.default_payment_method) {
      wallet.default_payment_method = method._id;
    }

    user.membership_plan = user.membership_plan || {};
    user.membership_plan.auto_renew_enabled = true;
    user.membership_plan.wallet_payment_method = method._id;

    await wallet.save();
    await user.save();

    return res.status(200).json({
      success: true,
      data: {
        auto_renew_enabled: true,
        membership_id: membership.membership_id,
        wallet_payment_method_id: method._id,
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

