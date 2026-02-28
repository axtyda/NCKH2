/**
 * Rate limit for session API to reduce abuse and brute force on create/payment/exit.
 * Applied to the whole /api/sessions router: 60 requests per minute per IP (configurable via env).
 */
const rateLimit = require('express-rate-limit');

const configService = require('../services/configService');
const windowMs = configService.get('session_rate_limit_window_ms');
const max = configService.get('session_rate_limit_max');

const sessionRateLimiter = rateLimit({
  windowMs,
  max,
  message: { message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = sessionRateLimiter;
