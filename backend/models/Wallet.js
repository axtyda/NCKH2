const mongoose = require("mongoose");

const { Schema } = mongoose;

const WalletSchema = new Schema(
  {
    // Human-friendly id like WALxxxxxxxx (derived from _id)
    wallet_id: { type: String, unique: true, index: true },

    user_id: { type: String, required: true, unique: true, index: true },

    // Default payment method for one-click / auto-renew flows
    default_payment_method: {
      type: Schema.Types.ObjectId,
      ref: "WalletPaymentMethod",
    },

    // Global auto-renew switch for the member
    auto_renew_enabled: { type: Boolean, default: false },

    // Optional link to a specific Membership that is currently auto-renewed
    auto_renew_membership: {
      type: Schema.Types.ObjectId,
      ref: "Membership",
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// Auto-generate wallet_id like "WAL" + compact suffix if not provided
WalletSchema.pre("save", function (next) {
  if (!this.wallet_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.wallet_id = `WAL${suffix}`;
  }
  next();
});

module.exports = mongoose.model("Wallet", WalletSchema);

