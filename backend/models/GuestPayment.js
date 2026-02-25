// GuestPayment.js
const mongoose = require("mongoose");

const { Schema } = mongoose;

const GuestPaymentSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, auto: true }, // ObjectID tự động tạo
    // Giữ nguyên khóa công khai để tránh phải migrate dữ liệu hiện có
    non_membership_id: { type: String, unique: true, index: true }, // ID duy nhất dạng "NMB" + hậu tố
    // Sử dụng Decimal128 để tránh lỗi làm tròn tiền tệ
    amount: { type: Schema.Types.Decimal128, required: true, min: 0 }, // Số tiền
    currency: { type: String, enum: ["USD", "VND"], required: true }, // Loại tiền tệ
    // Đánh dấu bản ghi cấu hình giá (rate card) thay vì giao dịch thanh toán cụ thể
    is_rate_card: { type: Boolean, default: false },
  },
  {
    // Chuẩn hóa: created_at + updated_at cho audit
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// Tối ưu truy vấn "latest rate by currency"
GuestPaymentSchema.index({ currency: 1, created_at: -1 });

// Tạo non_membership_id dạng "NMB" + hậu tố duy nhất nếu chưa được cung cấp
GuestPaymentSchema.pre("save", function (next) {
  if (!this.non_membership_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.non_membership_id = `NMB${suffix}`;
  }
  next();
});

// Sử dụng tên collection cũ để không mất dữ liệu hiện có
module.exports = mongoose.model("GuestPayment", GuestPaymentSchema, "nonmemberships");

