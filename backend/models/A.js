const mongoose = require("mongoose");

const ASchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    value: { type: String, default: "" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("A", ASchema);


