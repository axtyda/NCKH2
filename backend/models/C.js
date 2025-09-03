const mongoose = require("mongoose");

const CSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model("C", CSchema);


