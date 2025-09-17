const NonMembership = require("../models/NonMembership");

// Lấy tất cả giao dịch không thuộc gói thành viên
exports.getAllNonMemberships = async (req, res) => {
  try {
    const nonMemberships = await NonMembership.find();
    res.status(200).json({ success: true, data: nonMemberships });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Lấy giao dịch không thuộc gói thành viên theo ID
exports.getNonMembershipById = async (req, res) => {
  try {
    const nonMembership = await NonMembership.findById(req.params.id);
    if (!nonMembership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy giao dịch" });
    }
    res.status(200).json({ success: true, data: nonMembership });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Tạo giao dịch không thuộc gói thành viên mới
exports.createNonMembership = async (req, res) => {
  try {
    const { amount, currency } = req.body;
    if (!amount || !currency) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu thông tin bắt buộc" });
    }
    const nonMembership = new NonMembership({ amount, currency });
    await nonMembership.save();
    res.status(201).json({ success: true, data: nonMembership });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Cập nhật giao dịch không thuộc gói thành viên
exports.updateNonMembership = async (req, res) => {
  try {
    const { amount, currency } = req.body;
    const nonMembership = await NonMembership.findByIdAndUpdate(
      req.params.id,
      { amount, currency },
      { new: true, runValidators: true }
    );
    if (!nonMembership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy giao dịch" });
    }
    res.status(200).json({ success: true, data: nonMembership });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Xóa giao dịch không thuộc gói thành viên
exports.deleteNonMembership = async (req, res) => {
  try {
    const nonMembership = await NonMembership.findByIdAndDelete(req.params.id);
    if (!nonMembership) {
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
