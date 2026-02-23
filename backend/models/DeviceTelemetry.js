const mongoose = require("mongoose");
const { Schema } = mongoose;

const DeviceTelemetrySchema = new Schema(
  {
    device_id: { type: String, required: true, index: true },
    timestamp: { type: Date, default: Date.now, required: true },
    metrics: {
      uptime: { type: Number },
      last_event: { type: String },
      error_count: { type: Number, default: 0 },
      temperature: { type: Number },
      last_ping: { type: Date },
      // additional keys allowed via config
    },
  },
  { timestamps: false }
);

DeviceTelemetrySchema.index({ device_id: 1, timestamp: -1 });

module.exports = mongoose.model("DeviceTelemetry", DeviceTelemetrySchema);
