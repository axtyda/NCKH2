const mongoose = require("mongoose");
const { Schema } = mongoose;

const KioskStateSchema = new Schema(
  {
    current_transaction: { type: String, trim: true },
    last_action: { type: String, trim: true },
    last_action_at: { type: Date },
    operator_admin_id: { type: String, trim: true },
    operator_logged_in_at: { type: Date },
  },
  { _id: false }
);

const KioskSchema = new Schema(
  {
    kiosk_id: { type: String, unique: true, index: true, trim: true },
    device_id: { type: String, trim: true, index: true },
    lot_id: { type: String, required: true, index: true },
    zone_id: { type: String, trim: true, index: true },
    kiosk_type: {
      type: String,
      enum: ["entry", "exit", "payment", "combined"],
      required: true,
    },
    state: { type: KioskStateSchema, default: () => ({}) },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

KioskSchema.pre("save", function (next) {
  if (!this.kiosk_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.kiosk_id = `KIO${suffix}`;
  }
  next();
});

module.exports = mongoose.model("Kiosk", KioskSchema);
