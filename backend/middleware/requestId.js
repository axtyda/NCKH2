/**
 * Attaches a unique request ID to each request for tracing in logs.
 * Uses X-Request-Id header if present, otherwise generates one.
 */
const crypto = require('crypto');

function requestId(req, res, next) {
  req.id = req.headers['x-request-id'] || crypto.randomBytes(8).toString('hex');
  res.setHeader('X-Request-Id', req.id);
  next();
}

module.exports = requestId;
