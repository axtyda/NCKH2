const express = require("express");
const router = express.Router();
const {
  createAdmin,
  getAdmins,
  getAdminById,
  updateAdmin,
  deleteAdmin,
  loginAdmin,
  refreshAdmin,
  getDashboardStats,
} = require("../controllers/adminController");
const adminLoginRateLimiter = require("../middleware/rateLimitAdminLogin");
const { authenticate, requireAdmin, requireSuperAdmin } = require("../middleware/auth");

router.get("/stats", authenticate, requireAdmin, getDashboardStats);
router.post("/", requireSuperAdmin, createAdmin);
router.get("/", requireSuperAdmin, getAdmins);
router.get("/:id", requireSuperAdmin, getAdminById);
router.put("/:id", requireSuperAdmin, updateAdmin);
router.delete("/:id", requireSuperAdmin, deleteAdmin);

// Đăng nhập — rate limited to prevent brute force (per security-patterns)
router.post("/login", adminLoginRateLimiter, loginAdmin);
router.post("/refresh", refreshAdmin);

module.exports = router;
