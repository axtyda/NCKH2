/**
 * Rate limit for user login to reduce brute-force attacks.
 * Separate from admin login limiter to allow different thresholds.
 */
const rateLimit = require("express-rate-limit");

// For now use fixed, sensible defaults; can be wired to configService later if needed.
const userLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 attempts per IP per window
  message: { message: "Too many login attempts. Try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = userLoginRateLimiter;

