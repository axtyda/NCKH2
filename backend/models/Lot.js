const mongoose = require("mongoose");
const { Schema } = mongoose;

/**
 * Slot types for wayfinding and assignment
 */
const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];

/**
 * Slot Schema
 */
const SlotSchema = new Schema(
  {
    slotID: { type: Schema.Types.ObjectId, auto: true },
    slot_id: { type: String, trim: true }, // stable ID for API (e.g. SLOT-1-2-3)
    slotNumber: { type: String, required: true },
    slot_type: { type: String, enum: SLOT_TYPES, default: "regular" },
    status: {
      type: String,
      enum: ["available", "unavailable", "reserved"],
      default: "available",
    },
    isOccupied: { type: Boolean, default: false },
    position: {
      row: { type: Number, required: true },
      column: { type: Number, required: true },
    },
    /** Optional span: { rows, cols }. Default { rows: 1, cols: 2 } (horizontal 2-cell). Entry/exit use anchor (row,col) + span. */
    span: {
      rows: { type: Number },
      cols: { type: Number },
    },
    /** When reservation expires; slot treated as available if reserved_until < now. Optional for backward compatibility. */
    reserved_until: { type: Date },
    /** Session ID that claimed this reservation (optional). Set when session is created; advisory in V1. */
    reserved_session_id: { type: String },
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
    zone_id: { type: String, trim: true }, // stable ID for API (e.g. ZONE-A-1)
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
    capacity: {
      type: Number,
      required: true,
      min: [1, "capacity must be at least 1"],
    },
    /** Atomic counter for concurrent entry; increment on session create, decrement on complete. Reconcile with actual ongoing session count if drift. */
    ongoing_count: { type: Number, default: 0, min: 0 },
    zones: { type: [ZoneSchema], default: [] },
    /** Lifecycle status: active lots are in use; archived lots are kept for history/analytics but should not accept new sessions. */
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      index: true
    },
    /** When the lot was archived (soft-deleted). Null for active lots. */
    archived_at: { type: Date }
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

module.exports = mongoose.model("Lot", LotSchema);
