/**
 * Server-side audit logging for admin actions.
 * Records to SystemLog; redacts sensitive fields. Best-effort: errors are logged, not thrown.
 * See docs/ai/requirements/feature-system-log-audit.md and docs/ai/design/feature-system-log-audit.md.
 */
const SystemLog = require('../models/SystemLog');
const logger = require('./logger');

/** Keys to strip from oldValue/newValue (case-insensitive match on key names). */
const SENSITIVE_KEYS = [
  'password',
  'token',
  'jwt',
  'apiKey',
  'api_key',
  'secret',
  'accessToken',
  'refreshToken',
];

/**
 * Redact sensitive keys from a plain object. Nested objects are shallow-cleaned at top level only.
 * @param {object | null} obj - Value to redact (oldValue or newValue).
 * @returns {object | null} - Cloned object without sensitive keys, or null if input is null/undefined.
 */
function redactSensitive(obj) {
  if (obj == null) return null;
  if (typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const lower = (k) => String(k).toLowerCase();
  const isSensitive = (key) => SENSITIVE_KEYS.some((sk) => lower(key) === lower(sk));
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    if (!isSensitive(key)) out[key] = value;
  }
  return out;
}

/**
 * Resolve admin identifier from request. Uses req.user.id (JWT sub) or fallbacks.
 * @param {object} req - Express request (optional).
 * @returns {string} - admin_id string or 'unknown'.
 */
function getAdminId(req) {
  if (!req || !req.user) return 'unknown';
  const u = req.user;
  return u.id ?? u.admin_id ?? u.sub ?? 'unknown';
}

/**
 * Record an audit log entry. Best-effort: on SystemLog.create failure, logs error and does not throw.
 * @param {object} req - Express request (for req.user, req.ip, req.id).
 * @param {string} type - Action type: 'create' | 'update' | 'delete'.
 * @param {string} target - Target entity: e.g. 'user', 'lot', 'zone', 'slot', 'device', 'admin', 'membership', 'config', 'session'.
 * @param {object | null} oldValue - Previous state (for update/delete); null for create.
 * @param {object | null} newValue - New state (for create/update); null for delete.
 */
async function record(req, type, target, oldValue, newValue) {
  const admin_id = getAdminId(req);
  if (admin_id === 'unknown') {
    logger.warn('Audit record called without req.user; admin_id set to unknown', {
      requestId: req?.id,
      type,
      target,
    });
  }
  const ip = (req && req.ip) ? String(req.ip) : '';
  const oldRedacted = redactSensitive(oldValue);
  const newRedacted = redactSensitive(newValue);

  try {
    await SystemLog.create({
      admin_id,
      ip,
      action: {
        type,
        target,
        oldValue: oldRedacted,
        newValue: newRedacted,
      },
    });
  } catch (err) {
    logger.error('Audit log write failed', {
      requestId: req?.id,
      type,
      target,
      admin_id,
      error: err.message,
      stack: err.stack,
    });
    // Do not rethrow — best-effort audit must not fail the main request.
  }
}

module.exports = { record, redactSensitive, getAdminId, SENSITIVE_KEYS };
