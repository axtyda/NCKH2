const mongoose = require("mongoose");
const { Schema } = mongoose;

/**
 * Slot Schema
 */
const SlotSchema = new Schema(
  {
    slotID: { type: Schema.Types.ObjectId, auto: true },
    slotNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ["available", "unavailable", "reserved"],
      default: "available",
    },
    isOccupied: { type: Boolean, default: false },
    currentVehicleId: {
      type: Schema.Types.ObjectId,
      ref: "Vehicle",
      default: null,
    },
    position: {
      row: { type: Number, required: true },
      column: { type: Number, required: true },
    },
  },
  { _id: false }
);

/**
 * Map Layout Schema
 */
const MapLayoutSchema = new Schema(
  {
    row: { type: Number, required: true },
    column: { type: Number, required: true },
    layoutData: { type: Array, default: [] },
    slots: { type: [SlotSchema], default: [] },
  },
  { _id: false }
);

/**
 * Gate Schema
 */
const GateSchema = new Schema(
  {
    gateID: { type: Schema.Types.ObjectId, auto: true },
    gateName: { type: String, required: true },
    gateType: { type: String, enum: ["entry", "exit"], required: true },
    status: {
      type: String,
      enum: ["open", "closed", "maintenance"],
      default: "closed",
    },
  },
  { _id: false }
);

/**
 * Zone Schema
 */
const ZoneSchema = new Schema(
  {
    zoneID: { type: Schema.Types.ObjectId, auto: true },
    zoneName: { type: String, required: true },
    floor: { type: Number, required: true },
    totalSpace: { type: Number, required: true },
    mapLayout: { type: MapLayoutSchema, required: true },
    gates: { type: [GateSchema], default: [] },
    lastUpdated: { type: Date, default: Date.now },
  },
  { _id: false }
);

/**
 * Lot Schema
 */
const LotSchema = new Schema(
  {
    lot_id: { type: String, unique: true, index: true },
    lotName: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    capacity: { type: Number, required: true },
    zones: { type: [ZoneSchema], default: [] },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

module.exports = mongoose.model("Lot", LotSchema);
