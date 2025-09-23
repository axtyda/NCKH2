const mongoose = require("mongoose");

const { Schema } = mongoose;

const GuestCardSchema = new Schema(
  {
    card_id: { type: String, unique: true, index: true, required: true, trim: true },
    status: { type: String, enum: ["active", "disabled", "lost"], default: "active" },
    description: { type: String, trim: true }
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }
  }
);

module.exports = mongoose.model("GuestCard", GuestCardSchema);


