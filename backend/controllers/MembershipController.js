const Membership = require("../models/Membership");
const auditLog = require("../lib/auditLog");

// Lấy tất cả gói thành viên
exports.getAllMemberships = async (req, res) => {
  try {
    const memberships = await Membership.find();
    res.status(200).json({ success: true, data: memberships });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Lấy gói thành viên theo ID
exports.getMembershipById = async (req, res) => {
  try {
    const membership = await Membership.findOne({
      membership_id: req.params.id,
    });
    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }
    res.status(200).json({ success: true, data: membership });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Tạo gói thành viên mới
exports.createMembership = async (req, res) => {
  try {
    const { name, stat } = req.body;
    if (!name || !stat || !stat.duration || !stat.price) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu thông tin bắt buộc" });
    }
    const membership = new Membership({ name, stat });
    await membership.save();
    const membershipPlain = membership && typeof membership.toObject === "function" ? membership.toObject() : { ...membership };
    await auditLog.record(req, "create", "membership", null, membershipPlain);
    res.status(201).json({ success: true, data: membership });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ success: false, message: "Gói thành viên đã tồn tại" });
    }
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Cập nhật gói thành viên
exports.updateMembership = async (req, res) => {
  try {
    const { name, stat } = req.body;
    const existing = await Membership.findOne({ membership_id: req.params.id });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }
    const oldPlain = existing && typeof existing.toObject === "function" ? existing.toObject() : { ...existing };
    const membership = await Membership.findOneAndUpdate(
      { membership_id: req.params.id },
      { name, stat },
      { new: true, runValidators: true }
    );
    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }
    const newPlain = membership && typeof membership.toObject === "function" ? membership.toObject() : { ...membership };
    await auditLog.record(req, "update", "membership", oldPlain, newPlain);
    res.status(200).json({ success: true, data: membership });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Xóa gói thành viên
exports.deleteMembership = async (req, res) => {
  try {
    const membership = await Membership.findOneAndDelete({
      membership_id: req.params.id,
    });
    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }
    const deletedPlain = membership && typeof membership.toObject === "function" ? membership.toObject() : { ...membership };
    await auditLog.record(req, "delete", "membership", deletedPlain, null);
    res
      .status(200)
      .json({ success: true, message: "Xóa gói thành viên thành công" });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};
