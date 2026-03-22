const mongoose = require("mongoose");

const { Schema } = mongoose;

const PaymentSchema = new Schema(
  {
    // Human-friendly id like PAYxxxxxxxx (derived from _id)
    payment_id: { type: String, unique: true, index: true },

    user_id: { type: String, required: true, index: true },

    // Reference to Membership plan being paid for (optional for future reuse)
    membership_plan: { type: Schema.Types.ObjectId, ref: "Membership" },

    amount: {
      type: Schema.Types.Decimal128,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      enum: ["VND", "USD"],
      required: true,
    },

    type: {
      type: String,
      enum: ["one_time", "renewal"],
      default: "one_time",
    },

    status: {
      type: String,
      enum: ["pending", "authorized", "succeeded", "failed", "cancelled"],
      default: "pending",
      index: true,
    },

    provider: {
      type: String,
      default: "sepay",
      index: true,
    },

    // Provider-side identifiers
    provider_payment_id: { type: String, trim: true },
    provider_payment_method_id: { type: String, trim: true },

    // Optional link back to a wallet payment method in our system
    wallet_payment_method: {
      type: Schema.Types.ObjectId,
      ref: "WalletPaymentMethod",
    },

    // Whether this successful payment should create a wallet payment method for future use
    save_payment_method: { type: Boolean, default: false },

    // Optional error details for failed payments
    error_code: { type: String, trim: true },
    error_message: { type: String, trim: true },

    /** Expo / dev-client linking prefix from app at checkout (e.g. exp://192.168.x.x:8081/--). Used by GET /sepay/result. */
    mobile_deep_link_base: { type: String, trim: true },

    /** One-time token embedded in SePay success_url (?sepay_rt=) so /sepay/result can load this row even if invoice query params differ. */
    sepay_return_token: { type: String, trim: true, sparse: true, unique: true },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// Auto-generate payment_id like "PAY" + compact suffix if not provided
PaymentSchema.pre("save", function (next) {
  if (!this.payment_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.payment_id = `PAY${suffix}`;
  }
  next();
});

module.exports = mongoose.model("Payment", PaymentSchema);

