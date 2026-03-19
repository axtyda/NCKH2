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
} = require("../controllers/adminController");
const adminLoginRateLimiter = require("../middleware/rateLimitAdminLogin");

router.post("/", createAdmin);
router.get("/", getAdmins);
router.get("/:id", getAdminById);
router.put("/:id", updateAdmin);
router.delete("/:id", deleteAdmin);

// Đăng nhập — rate limited to prevent brute force (per security-patterns)
router.post("/login", adminLoginRateLimiter, loginAdmin);
router.post("/refresh", refreshAdmin);

module.exports = router;
