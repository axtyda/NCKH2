const express = require("express");
const router = express.Router();

const { register, login, refresh } = require("../controllers/AuthController");
const userLoginRateLimiter = require("../middleware/rateLimitUserLogin");

// Public registration endpoint for mobile users
router.post("/register", register);

// Public login endpoint for mobile users (rate limited)
router.post("/login", userLoginRateLimiter, login);

// Public refresh endpoint for exchanging refresh token for new access token
router.post("/refresh", refresh);

module.exports = router;

