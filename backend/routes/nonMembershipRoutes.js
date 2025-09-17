const express = require("express");
const router = express.Router();
const NonMembershipController = require("../controllers/NonMembershipController");

// Định nghĩa các route cho NonMembership
router.get("/", NonMembershipController.getAllNonMemberships); // Lấy tất cả giao dịch
router.get("/:non_membership_id", NonMembershipController.getNonMembershipById); // Lấy giao dịch theo non_membership_id
router.post("/", NonMembershipController.createNonMembership); // Tạo giao dịch mới
router.put("/:non_membership_id", NonMembershipController.updateNonMembership); // Cập nhật giao dịch
router.delete("/:non_membership_id", NonMembershipController.deleteNonMembership); // Xóa giao dịch

module.exports = router;
