/**
 * Rate limit for admin login to reduce brute-force attacks.
 * Per security-patterns: strict limit on auth endpoints (e.g. 5 per 15 min).
 */
const rateLimit = require("express-rate-limit");

const configService = require("../services/configService");
const windowMs = configService.get("admin_login_rate_limit_window_ms");
const max = configService.get("admin_login_rate_limit_max");

const adminLoginRateLimiter = rateLimit({
  windowMs,
  max,
  message: { message: "Too many login attempts. Try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = adminLoginRateLimiter;
