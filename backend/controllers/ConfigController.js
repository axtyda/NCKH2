/**
 * Config API: GET (effective config, sensitive masked), PATCH (update any key, effect metadata).
 * Admin-only. Used by routes/configRoutes.js.
 */
const configService = require('../services/configService');
const Config = require('../models/Config');
const Admin = require('../models/Admin');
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
async function getEffectiveConfig(req, res, next) {
  try {
    const full = configService.getConfig();
    const schema = getSchema();
    const sensitive = new Set(getSensitiveKeys());
    const reveal = String(req.query?.revealSecrets ?? '').toLowerCase();
    const revealRequested = reveal === 'true' || reveal === '1';
    let allowSensitive = false;

    if (revealRequested) {
      const password = req.headers['x-admin-password'];
      if (!password || typeof password !== 'string') {
        return res.status(403).json({ success: false, message: 'Admin password required to reveal secrets' });
      }

      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(403).json({ success: false, message: 'Admin context missing' });
      }

      const admin = await Admin.findOne({ admin_id: adminId });
      if (!admin) {
        return res.status(403).json({ success: false, message: 'Invalid credentials' });
      }

      const ok = await admin.comparePassword(password);
      if (!ok) {
        return res.status(403).json({ success: false, message: 'Invalid credentials' });
      }

      allowSensitive = true;
    }

    const shouldMaskSensitive = !allowSensitive;
    const masked = {};
    const maskedEnv = {};
    const effects = {};
    for (const [key, value] of Object.entries(full)) {
      masked[key] = sensitive.has(key) && shouldMaskSensitive ? SENSITIVE_MASK : value;
      if (schema[key] && schema[key].effect) effects[key] = schema[key].effect;
    }

    // .env preview: values resolved from process.env with config defaults,
    // masked for sensitive keys (never return secrets in plain text).
    const envValues = Config.buildFromEnv();
    for (const key of Object.keys(schema)) {
      const raw = envValues[key];
      maskedEnv[key] = sensitive.has(key) && shouldMaskSensitive ? SENSITIVE_MASK : raw;
    }

    res.json({ ...masked, effects, env: maskedEnv });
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
