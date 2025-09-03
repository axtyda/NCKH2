const mongoose = require("mongoose");

const BSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    count: { type: Number, default: 0 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("B", BSchema);


