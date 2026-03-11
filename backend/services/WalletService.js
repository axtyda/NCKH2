const Wallet = require("../models/Wallet");
const WalletPaymentMethod = require("../models/WalletPaymentMethod");

async function getOrCreateWalletForUser(userId) {
  let wallet = await Wallet.findOne({ user_id: userId });
  if (!wallet) {
    wallet = new Wallet({ user_id: userId });
    await wallet.save();
  }
  return wallet;
}

async function listPaymentMethods(walletId) {
  return WalletPaymentMethod.find({ wallet: walletId }).sort({ created_at: 1 });
}

async function addPaymentMethod({ wallet, provider, providerPaymentMethodId, label }) {
  const method = new WalletPaymentMethod({
    wallet: wallet._id,
    provider: provider || "sepay",
    provider_payment_method_id: providerPaymentMethodId,
    label,
    status: "active",
  });
  await method.save();

  if (!wallet.default_payment_method) {
    wallet.default_payment_method = method._id;
    await wallet.save();
  }

  return method;
}

async function markMethodInactive(method) {
  method.status = "inactive";
  await method.save();
}

module.exports = {
  getOrCreateWalletForUser,
  listPaymentMethods,
  addPaymentMethod,
  markMethodInactive,
};

