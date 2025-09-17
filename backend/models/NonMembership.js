// NonMembership.js
const mongoose = require("mongoose");

const { Schema } = mongoose;

const NonMembershipSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, auto: true }, // ObjectID tự động tạo
    non_membership_id: { type: String, unique: true, index: true }, // ID duy nhất dạng "NMB" + hậu tố
    amount: { type: Number, required: true }, // Số tiền
    currency: { type: String, enum: ["USD", "VND"], required: true }, // Loại tiền tệ
  },
  {
    timestamps: { createdAt: "createAt", updatedAt: false }, // Chỉ giữ createAt theo yêu cầu
  }
);

// Tạo non_membership_id dạng "NMB" + hậu tố duy nhất nếu chưa được cung cấp
NonMembershipSchema.pre("save", function (next) {
  if (!this.non_membership_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.non_membership_id = `NMB${suffix}`;
  }
  next();
});

module.exports = mongoose.model("NonMembership", NonMembershipSchema);
