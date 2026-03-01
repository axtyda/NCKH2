/**
 * Rate limit for admin login to reduce brute-force attacks.
 * Per security-patterns: strict limit on auth endpoints (e.g. 5 per 15 min).
 */
const rateLimit = require("express-rate-limit");

const configService = require("../services/configService");
// Load-time invocation: configService may not be fully initialized yet;
// values fall back to env vars or defaults. Acceptable for rate-limiter setup.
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
