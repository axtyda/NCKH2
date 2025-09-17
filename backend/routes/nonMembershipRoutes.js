const express = require("express");
const router = express.Router();
const NonMembershipController = require("../controllers/NonMembershipController");

// Định nghĩa các route cho NonMembership
router.get("/", NonMembershipController.getAllNonMemberships); // Lấy tất cả giao dịch
router.get("/:id", NonMembershipController.getNonMembershipById); // Lấy giao dịch theo ID
router.post("/", NonMembershipController.createNonMembership); // Tạo giao dịch mới
router.put("/:id", NonMembershipController.updateNonMembership); // Cập nhật giao dịch
router.delete("/:id", NonMembershipController.deleteNonMembership); // Xóa giao dịch

module.exports = router;
