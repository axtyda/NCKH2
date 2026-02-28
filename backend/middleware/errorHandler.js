/**
 * Centralized error handler for Express.
 * Maps ValidationError → 400, ApiError → statusCode, unknown → 500.
 * Returns consistent { message, error? } and logs with context (e.g. requestId).
 */
const mongoose = require('mongoose');
const logger = require('../lib/logger');

/**
 * Optional custom error class for API errors with status code.
 * Usage: next(new ApiError(404, 'Session not found'));
 */
class ApiError extends Error {
  constructor(statusCode = 500, message = 'Internal server error') {
    super(message);
    this.statusCode = statusCode;
    this.name = 'ApiError';
  }
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const requestId = req.id || req.headers['x-request-id'] || 'no-request-id';
  const statusCode = resolveStatusCode(err);
  const body = { message: err.message || 'An error occurred' };
  const configService = require('../services/configService');
  if (configService.get('node_env') !== 'production' && err.stack) {
    body.error = err.message;
    body.stack = err.stack;
  } else if (err.message && statusCode >= 500) {
    body.error = err.message;
  }

  logger.error('Request error', {
    requestId,
    method: req.method,
    path: req.path,
    statusCode,
    message: err.message,
    name: err.name,
    stack: err.stack
  });

  res.status(statusCode).json(body);
}

function resolveStatusCode(err) {
  if (err.statusCode && typeof err.statusCode === 'number') {
    return err.statusCode;
  }
  if (err.name === 'ValidationError' && err instanceof mongoose.Error.ValidationError) {
    return 400;
  }
  if (err.name === 'CastError' && err instanceof mongoose.Error.CastError) {
    return 400;
  }
  return 500;
}

module.exports = { errorHandler, ApiError };
