const mongoose = require("mongoose");

const { Schema } = mongoose;

const WalletPaymentMethodSchema = new Schema(
  {
    wallet: {
      type: Schema.Types.ObjectId,
      ref: "Wallet",
      required: true,
      index: true,
    },

    provider: {
      type: String,
      default: "sepay",
      index: true,
    },

    // Opaque token or identifier returned by the payment provider
    provider_payment_method_id: {
      type: String,
      required: true,
      trim: true,
    },

    // Non-sensitive, user-friendly label (e.g. card type or account nickname)
    label: { type: String, trim: true },

    status: {
      type: String,
      enum: ["active", "inactive", "expired"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

WalletPaymentMethodSchema.index(
  { wallet: 1, provider: 1, provider_payment_method_id: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "WalletPaymentMethod",
  WalletPaymentMethodSchema
);

