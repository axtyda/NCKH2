// NonMembership.js
const mongoose = require("mongoose");

const { Schema } = mongoose;

const NonMembershipSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, auto: true }, // ObjectID tự động tạo
    amount: { type: Number, required: true }, // Số tiền
    currency: { type: String, enum: ["USD", "VND"], required: true }, // Loại tiền tệ
  },
  {
    timestamps: { createdAt: "createAt", updatedAt: false }, // Chỉ giữ createAt theo yêu cầu
  }
);

module.exports = mongoose.model("NonMembership", NonMembershipSchema);
