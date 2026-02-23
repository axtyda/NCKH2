const mongoose = require("mongoose");
const { Schema } = mongoose;

const SlotPatternItemSchema = new Schema(
  {
    row: { type: Number, required: true },
    col: { type: Number, required: true },
    type: {
      type: String,
      enum: ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"],
      default: "regular",
    },
  },
  { _id: false }
);

const LayoutTemplateSchema = new Schema(
  {
    template_id: { type: String, unique: true, index: true, trim: true },
    layout_type: {
      type: String,
      enum: ["grid", "l_shape", "spiral", "custom"],
      required: true,
    },
    dimensions: {
      rows: { type: Number, required: true },
      cols: { type: Number, required: true },
    },
    slot_pattern: { type: [SlotPatternItemSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("LayoutTemplate", LayoutTemplateSchema);
