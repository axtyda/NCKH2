const mongoose = require("mongoose");

const { Schema } = mongoose;

const OutputSchema = new Schema(
  {
    command: { type: String, trim: true },
    params: { type: Schema.Types.Mixed },
    value: { type: Buffer },
    unit: { type: String, trim: true },
    raw: { type: Buffer },
    at: { type: Date }
  },
  { _id: false }
);

const TargetSchema = new Schema(
  {
    kind: { type: String, enum: ["lot", "zone", "slot", "gate"] },
    // These reference business identifiers rather than ObjectIds per spec
    lot_id: { type: String, trim: true },
    zone_id: { type: String, trim: true },
    gate_id: { type: String, trim: true },
    slot_id: { type: String, trim: true }
  },
  { _id: false }
);

const MqttSchema = new Schema(
  {
    broker_ip: {
      type: String,
      trim: true,
      // Accept any IPv4 address
      match: [/^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/, "Invalid broker IPv4 address"]
    },
    topic: { type: String, trim: true },
    event_type: { type: String, trim: true },
    last_message: { type: String },
    last_seen_at: { type: Date }
  },
  { _id: false }
);

const StatusSchema = new Schema(
  {
    // Field name is literally "type"; wrap with object to avoid Mongoose confusion
    type: { type: String, enum: ["active", "inactive", "maintenance", "error"], default: "inactive" }
  },
  { _id: false }
);

const DeviceSchema = new Schema(
  {
    // Example: DIDabc123 (can be auto-generated if desired later)
    device_id: { type: String, unique: true, index: true, trim: true },

    name: { type: String, trim: true },

    /**
     * Logical device role, independent of spatial target:
     * - sensor: occupancy sensor, ANPR camera, etc.
     * - light: lighting controller (typically per zone)
     * - ventilation: ventilation/fan controller (typically per zone)
     * - gate_controller: gate/barrier controller
     * - generic: default catch-all for other device types
     */
    role: {
      type: String,
      enum: ["sensor", "light", "ventilation", "gate_controller", "generic"],
      default: "generic",
      trim: true
    },

    status: { type: StatusSchema, default: { type: "inactive" } },

    target: { type: TargetSchema },

    output: { type: OutputSchema },

    // Persisted copy of the most recent output, if you choose to store it
    latest_output: { type: OutputSchema },

    mqtt: { type: MqttSchema },

    // Grid position when device is assigned to a specific cell on a zone layout
    grid_position: {
      type: new Schema({ row: Number, column: Number }, { _id: false }),
    },

    // Arbitrary per-device configuration blob
    config: { type: Schema.Types.Mixed }
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }
  }
);

// Virtual for camelCase accessors (optional ergonomics)
DeviceSchema.virtual("latestOutput").get(function () {
  return this.latest_output || this.output || null;
});

// Keep latest_output in sync when output changes
DeviceSchema.pre("save", function (next) {
  if (this.isModified("output") && this.output) {
    this.latest_output = this.output;
  }
  next();
});

module.exports = mongoose.model("Device", DeviceSchema);


