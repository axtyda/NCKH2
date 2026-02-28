/**
 * Config API: GET (effective config, sensitive masked), PATCH (update any key, effect metadata).
 * Admin-only. Used by routes/configRoutes.js.
 */
const configService = require('../services/configService');
const Config = require('../models/Config');
const { getSchema, getSensitiveKeys, getRestartRequiredKeys, getAuthReconfirmKeys } = require('../lib/configSchema');

function maskSensitiveConfig(obj) {
  const sensitive = new Set(getSensitiveKeys());
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = sensitive.has(k) ? SENSITIVE_MASK : v;
  }
  return out;
}
const { validatePayload } = require('../lib/configValidation');
const auditLog = require('../lib/auditLog');

const SENSITIVE_MASK = '••••';

/**
 * GET: effective config with sensitive values masked; optional per-key effect metadata.
 */
function getEffectiveConfig(req, res, next) {
  try {
    const full = configService.getConfig();
    const schema = getSchema();
    const sensitive = new Set(getSensitiveKeys());
    const masked = {};
    const effects = {};
    for (const [key, value] of Object.entries(full)) {
      masked[key] = sensitive.has(key) ? SENSITIVE_MASK : value;
      if (schema[key] && schema[key].effect) effects[key] = schema[key].effect;
    }
    res.json({ ...masked, effects });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH: validate body, update store, refresh immediate keys, return effect metadata.
 */
async function patchConfig(req, res, next) {
  try {
    const result = validatePayload(req.body);
    if (!result.valid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.errors
      });
    }
    if (!result.coerced || Object.keys(result.coerced).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid config keys to update'
      });
    }

    const updatedKeys = Object.keys(result.coerced);
    const restartKeys = new Set(getRestartRequiredKeys());
    const authReconfirmKeys = new Set(getAuthReconfirmKeys());

    const oldConfig = configService.getConfig();
    const oldValue = {};
    for (const k of updatedKeys) {
      if (Object.prototype.hasOwnProperty.call(oldConfig, k)) oldValue[k] = oldConfig[k];
    }

    await Config.updateRuntimeConfig(result.coerced);

    const hasImmediate = updatedKeys.some(k => !restartKeys.has(k));
    if (hasImmediate) {
      await configService.refreshImmediateFromStore();
    }

    const requires_restart = updatedKeys.filter(k => restartKeys.has(k));
    const requires_auth_reconfirm = updatedKeys.filter(k => authReconfirmKeys.has(k));

    const safeOld = maskSensitiveConfig(oldValue);
    const safeNew = maskSensitiveConfig(result.coerced);
    await auditLog.record(req, 'update', 'config', safeOld, safeNew);

    res.json({
      success: true,
      applied: true,
      ...(requires_restart.length > 0 && { requires_restart }),
      ...(requires_auth_reconfirm.length > 0 && { requires_auth_reconfirm })
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getEffectiveConfig,
  patchConfig
};
