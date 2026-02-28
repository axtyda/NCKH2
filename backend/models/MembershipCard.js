const mongoose = require("mongoose");

const { Schema } = mongoose;

/**
 * MembershipCard: inventory of physical membership RFID cards.
 * card_id must be unique across this collection; cross-entity uniqueness
 * against users/guest cards is enforced at assignment time via rfidUniqueness.
 */
const MembershipCardSchema = new Schema(
  {
    card_id: { type: String, required: true, unique: true, index: true, trim: true },
    status: {
      type: String,
      enum: ["available", "assigned", "disabled"],
      default: "available",
      index: true,
    },
    assigned_user_id: { type: String, trim: true }, // references User.user_id (business id)
    lot_id: { type: String, trim: true }, // optional: lot where this card is intended to be used
    batch_id: { type: String, trim: true }, // optional: import/batch identifier
    metadata: { type: Schema.Types.Mixed }, // optional arbitrary data (e.g. printed code, notes)
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

module.exports = mongoose.model("MembershipCard", MembershipCardSchema);

