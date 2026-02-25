// GuestPayment controller (legacy file name kept for compatibility)
const GuestPayment = require("../models/GuestPayment");

// Lấy tất cả giao dịch khách (GuestPayment)
exports.getAllNonMemberships = async (req, res) => {
  try {
    const guestPayments = await GuestPayment.find();
    res.status(200).json({ success: true, data: guestPayments });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Lấy giao dịch khách theo non_membership_id
exports.getNonMembershipById = async (req, res) => {
  try {
    const guestPayment = await GuestPayment.findOne({
      non_membership_id: req.params.non_membership_id,
    });
    if (!guestPayment) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy giao dịch" });
    }
    res.status(200).json({ success: true, data: guestPayment });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Tạo giao dịch khách mới
exports.createNonMembership = async (req, res) => {
  try {
    const { amount, currency } = req.body;
    if (!amount || !currency) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu thông tin bắt buộc" });
    }
    const guestPayment = new GuestPayment({ amount, currency });
    await guestPayment.save();
    res.status(201).json({ success: true, data: guestPayment });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Cập nhật giao dịch khách theo non_membership_id
exports.updateNonMembership = async (req, res) => {
  try {
    const { amount, currency } = req.body;
    const guestPayment = await GuestPayment.findOneAndUpdate(
      { non_membership_id: req.params.non_membership_id },
      { amount, currency },
      { new: true, runValidators: true }
    );
    if (!guestPayment) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy giao dịch" });
    }
    res.status(200).json({ success: true, data: guestPayment });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Xóa giao dịch khách theo non_membership_id
exports.deleteNonMembership = async (req, res) => {
  try {
    const guestPayment = await GuestPayment.findOneAndDelete({
      non_membership_id: req.params.non_membership_id,
    });
    if (!guestPayment) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy giao dịch" });
    }
    res
      .status(200)
      .json({ success: true, message: "Xóa giao dịch thành công" });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};
