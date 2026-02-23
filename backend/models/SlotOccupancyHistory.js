const mongoose = require("mongoose");
const { Schema } = mongoose;

const SlotOccupancyHistorySchema = new Schema(
  {
    slot_id: { type: String, required: true, index: true },
    lot_id: { type: String, required: true, index: true },
    zone_id: { type: String, required: true, index: true },
    session_id: { type: String, default: null, index: true },
    status: {
      type: String,
      enum: ["occupied", "vacant"],
      required: true,
    },
    detected_at: { type: Date, default: Date.now, required: true },
    detector_id: { type: String, trim: true },
    sensor_id: { type: String, trim: true },
    detection_confidence: { type: Number, min: 0, max: 1 },
  },
  { timestamps: true }
);

SlotOccupancyHistorySchema.index({ lot_id: 1, slot_id: 1, detected_at: -1 });
SlotOccupancyHistorySchema.index({ detected_at: -1 });

module.exports = mongoose.model("SlotOccupancyHistory", SlotOccupancyHistorySchema);
