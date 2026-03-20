const Membership = require("../models/Membership");
const User = require("../models/User");
const auditLog = require("../lib/auditLog");
const { grantMembership } = require("../controllers/UserController");
const { createMembershipPayment } = require("../services/SepayMembershipService");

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
    const { id } = req.params;
    
    // 1. Tìm gói thành viên để lấy _id
    const membership = await Membership.findOne({ membership_id: id });
    if (!membership) {
      return res.status(404).json({ success: false, message: "Không tìm thấy gói thành viên" });
    }

    // 2. Kiểm tra xem có người dùng nào đang sử dụng gói này không
    const usersCount = await User.countDocuments({ "membership_plan.plan": membership._id });
    if (usersCount > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Không thể xóa gói này vì đang có ${usersCount} người dùng sử dụng. Hãy thu hồi gói của họ trước.` 
      });
    }

    // 3. Thực hiện xóa
    await Membership.deleteOne({ _id: membership._id });
    
    const deletedPlain = membership && typeof membership.toObject === "function" ? membership.toObject() : { ...membership };
    await auditLog.record(req, "delete", "membership", deletedPlain, null);
    
    res.status(200).json({ success: true, message: "Xóa gói thành viên thành công" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Mua gói thành viên cho người dùng hiện tại (mobile)
// POST /api/memberships/:id/purchase
exports.purchaseMembership = async (req, res) => {
  try {
    // Xác thực đã được thực hiện bởi middleware authenticate ở cấp router/app.
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const membership = await Membership.findOne({
      membership_id: req.params.id,
    });

    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }

    // Load current user
    const user = await User.findOne({ user_id: req.user.id });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Do not allow buying the same plan again (memberships are not stackable like currency)
    if (
      user.membership_plan &&
      user.membership_plan.status === "yes" &&
      user.membership_plan.plan &&
      String(user.membership_plan.plan) === String(membership._id)
    ) {
      return res.status(400).json({
        success: false,
        message: "You already have this membership plan",
      });
    }

    // Gắn user hiện tại vào params để tái sử dụng luồng grantMembership.
    req.params = {
      ...(req.params || {}),
      uid: req.user.id,
    };

    // Đảm bảo plan trỏ tới Membership hiện tại; tính toán start_date/end_date từ stat.duration nếu chưa được cung cấp.
    const body = req.body || {};
    const now = new Date();
    let startDate = body.start_date ? new Date(body.start_date) : now;
    let endDate =
      body.end_date != null ? new Date(body.end_date) : undefined;

    if (!endDate && membership.stat && typeof membership.stat.duration === "number") {
      const d = new Date(startDate);
      d.setMonth(d.getMonth() + membership.stat.duration);
      endDate = d;
    }

    req.body = {
      ...body,
      plan: membership._id,
      start_date: startDate.toISOString(),
      end_date: endDate ? endDate.toISOString() : undefined,
    };

    // Ủy quyền cho grantMembership xử lý cập nhật membership_plan, RFID, và audit log.
    return grantMembership(req, res);
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};

// Khởi tạo thanh toán SePay cho gói thành viên (không tự động gán membership)
// POST /api/memberships/:id/purchase-sepay
exports.initiateSepayMembershipPurchase = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ success: false, message: "Thiếu thông tin người dùng đã xác thực" });
    }

    const membership = await Membership.findOne({
      membership_id: req.params.id,
    });

    if (!membership) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy gói thành viên" });
    }

    const user = await User.findOne({ user_id: req.user.id });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Không cho phép mua lại cùng gói đang còn hiệu lực
    if (
      user.membership_plan &&
      user.membership_plan.status === "yes" &&
      user.membership_plan.plan &&
      String(user.membership_plan.plan) === String(membership._id)
    ) {
      return res.status(400).json({
        success: false,
        message: "You already have this membership plan",
      });
    }

    const amountNumber =
      typeof membership.stat?.price === "number"
        ? membership.stat.price
        : Number(String(membership.stat?.price || 0));

    if (!(amountNumber > 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid membership price for SePay payment",
      });
    }

    const { returnUrl, notifyUrl, walletPaymentMethodId, save_payment_method } = req.body || {};

    const { payment, payment_url } = await createMembershipPayment({
      userId: user.user_id,
      membershipId: membership._id,
      amount: Math.round(amountNumber),
      currency: "VND",
      type: "one_time",
      walletPaymentMethodId,
      savePaymentMethod: Boolean(save_payment_method),
      returnUrl,
      notifyUrl,
    });

    return res.status(201).json({
      success: true,
      data: {
        payment_id: payment.payment_id,
        payment_url,
        provider: payment.provider,
        amount: amountNumber,
        currency: "VND",
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Lỗi server", error: error.message });
  }
};
