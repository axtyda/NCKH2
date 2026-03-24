const mongoose = require("mongoose");

const { Schema } = mongoose;

const TransactionSchema = new Schema(
  {
    transaction_id: { type: String, unique: true, index: true },
    type: { 
      type: String, 
      enum: ["membership", "parking"], 
      required: true,
      index: true
    },
    amount: { 
      type: Schema.Types.Decimal128, 
      required: true, 
      min: 0 
    },
    currency: { 
      type: String, 
      enum: ["VND", "USD"], 
      default: "VND" 
    },
    user_id: { type: String, trim: true, index: true }, // UID for members, or 'default_guest'
    reference_id: { type: String, trim: true }, // session_id or membership_id
    lot_id: { type: String, trim: true, index: true },
    description: { type: String, trim: true },
    status: { 
      type: String, 
      enum: ["completed", "failed", "pending"], 
      default: "completed" 
    },
    metadata: { type: Schema.Types.Mixed },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// Index for revenue reports by date
TransactionSchema.index({ type: 1, status: 1, created_at: -1 });

// Generate transaction_id like "TXN" + compact unique suffix
TransactionSchema.pre("save", function (next) {
  if (!this.transaction_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.transaction_id = `TXN${suffix}`;
  }
  next();
});

module.exports = mongoose.model("Transaction", TransactionSchema);
