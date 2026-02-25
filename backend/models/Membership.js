// Membership.js
const mongoose = require("mongoose");

const { Schema } = mongoose;

const StatSchema = new Schema(
  {
    duration: { type: Number, required: true }, // Thời hạn (tháng)
    // Sử dụng Decimal128 để tránh lỗi làm tròn tiền tệ
    price: { type: Schema.Types.Decimal128, required: true }, // Giá của gói thành viên
  },
  { _id: false }
);

const MembershipSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, auto: true }, // ObjectID tự động tạo
    membership_id: { type: String, unique: true, index: true }, // ID duy nhất dạng "MEM" + hậu tố
    name: { type: String, trim: true, required: true }, // Tên gói thành viên
    stat: { type: StatSchema, required: true }, // Chi tiết thời hạn và giá
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, // created_at + updated_at for auditing
  }
);

// Tạo membership_id dạng "MEM" + hậu tố duy nhất nếu chưa được cung cấp
MembershipSchema.pre("save", function (next) {
  if (!this.membership_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.membership_id = `MEM${suffix}`;
  }
  next();
});

module.exports = mongoose.model("Membership", MembershipSchema);
