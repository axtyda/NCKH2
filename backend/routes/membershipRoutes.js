const express = require("express");
const router = express.Router();
const MembershipController = require("../controllers/MembershipController");
const { requireRole } = require("../middleware/auth");

// Định nghĩa các route cho Membership
router.get("/", MembershipController.getAllMemberships); // Lấy tất cả gói thành viên
router.get("/:id", MembershipController.getMembershipById); // Lấy gói thành viên theo ID
router.post("/", MembershipController.createMembership); // Tạo gói thành viên mới
router.put("/:id", MembershipController.updateMembership); // Cập nhật gói thành viên
router.delete("/:id", MembershipController.deleteMembership); // Xóa gói thành viên
router.post(
  "/:id/purchase",
  requireRole(["user"]),
  MembershipController.purchaseMembership
); // Người dùng mua gói thành viên cho chính mình

// Khởi tạo thanh toán SePay cho gói thành viên (mobile)
router.post(
  "/:id/purchase-sepay",
  requireRole(["user"]),
  MembershipController.initiateSepayMembershipPurchase
);

// Verify a SePay membership payment after deep-link return (mobile).
router.post(
  "/payments/:paymentId/verify-sepay",
  requireRole(["user"]),
  MembershipController.verifySepayMembershipPayment
);

module.exports = router;
