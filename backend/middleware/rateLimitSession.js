/**
 * Rate limit for session API to reduce abuse and brute force on create/payment/exit.
 * Applied to the whole /api/sessions router: 60 requests per minute per IP (configurable via env).
 */
const rateLimit = require('express-rate-limit');

const windowMs = Number(process.env.SESSION_RATE_LIMIT_WINDOW_MS) || 60 * 1000; // 1 minute
const max = Number(process.env.SESSION_RATE_LIMIT_MAX) || 60; // 60 per minute per IP

const sessionRateLimiter = rateLimit({
  windowMs,
  max,
  message: { message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = sessionRateLimiter;
