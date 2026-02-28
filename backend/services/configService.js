/**
 * Runtime config service: merge store + env + defaults.
 * - At startup (init): load from DB, build effective config, keep startup snapshot for
 *   restart_required and auth_reconfirm_required keys. Immediate keys use TTL cache.
 * - get(key): restart/auth from startup snapshot; immediate from cache (TTL 15s), refresh on expiry.
 * - getConfig(): full effective config.
 * - refreshImmediateFromStore(): called on PATCH; loads fresh immediate values, resets cache TTL.
 *
 * Merge order: store → env → default.
 * Cache TTL: 15s for immediate keys; avoids DB read on every request.
 */
const Config = require('../models/Config');

/** TTL in ms for immediate-key cache. After expiry, next get() triggers refresh from store. */
const IMMEDIATE_CACHE_TTL_MS = 15 * 1000;
const {
  getSchema,
  getDefaults,
  KEY_TO_ENV,
  getRestartRequiredKeys,
  getImmediateKeys
} = require('../lib/configSchema');

const logger = require('../lib/logger');

let initialized = false;
let startupSnapshot = {};
let immediateValues = {};
let refreshIntervalId = null;

/**
 * Get value from process.env for a config key.
 */
function getEnvValue(key) {
  const envName = KEY_TO_ENV[key];
  if (!envName) return undefined;
  return process.env[envName];
}

/**
 * Coerce raw value to schema type.
 */
function coerce(key, value, meta) {
  if (value === undefined || value === null) return meta.default;
  if (meta.type === 'number') return Number(value);
  if (meta.type === 'boolean')
    return value === true || value === 'true' || value === '1';
  if (meta.type === 'string') return String(value).trim();
  return value;
}

/**
 * Resolve effective value: store → env → default.
 */
function resolveValue(key, storeVal, meta) {
  const envVal = getEnvValue(key);
  const def = meta.default;
  const raw =
    storeVal !== undefined && storeVal !== null && storeVal !== ''
      ? storeVal
      : envVal !== undefined && envVal !== ''
        ? envVal
        : def;
  return coerce(key, raw, meta);
}

/**
 * Initialize config service: load from store, build startup snapshot and immediate values.
 * Call after mongoose.connect(). Falls back to env/default if DB read fails.
 */
async function init() {
  if (initialized) return;
  const schema = getSchema();
  const defaults = getDefaults();
  const restartKeys = new Set(getRestartRequiredKeys());
  const immediateKeys = new Set(getImmediateKeys());

  let doc = null;
  try {
    doc = await Config.findRuntimeDoc();
  } catch (err) {
    logger.warn('Config service: failed to load from store, using env/defaults', {
      err: err.message
    });
  }

  for (const [key, meta] of Object.entries(schema)) {
    const storeVal = doc ? doc[key] : undefined;
    const resolved = resolveValue(key, storeVal, meta);

    if (restartKeys.has(key)) {
      startupSnapshot[key] = resolved;
    } else if (immediateKeys.has(key)) {
      immediateValues[key] = resolved;
    }
  }

  initialized = true;
  if (refreshIntervalId) clearInterval(refreshIntervalId);
  const interval = setInterval(() => {
    refreshImmediateFromStore().catch((err) =>
      logger.warn('Config service: TTL refresh failed', { err: err.message })
    );
  }, IMMEDIATE_CACHE_TTL_MS);
  interval.unref?.(); // Don't keep process alive in tests
  refreshIntervalId = interval;
  logger.info('Config service initialized', {
    fromStore: !!doc,
    restartKeysCount: Object.keys(startupSnapshot).length,
    immediateKeysCount: Object.keys(immediateValues).length,
    cacheTtlMs: IMMEDIATE_CACHE_TTL_MS
  });
}

/**
 * Get effective value for a key.
 * Restart/auth keys: from startup snapshot (never changes until process restart).
 * Immediate keys: from in-memory cache, refreshed every TTL and on PATCH.
 * If not initialized, falls back to env/default.
 */
function get(key) {
  const schema = getSchema();
  const meta = schema[key];
  if (!meta) return undefined;

  if (!initialized) {
    return resolveValue(key, undefined, meta);
  }

  if (startupSnapshot[key] !== undefined) return startupSnapshot[key];
  if (immediateValues[key] !== undefined) return immediateValues[key];
  return getDefaults()[key];
}

/**
 * Get full effective config (all keys). Sensitive values are NOT masked here;
 * masking is done in the API layer for GET response.
 */
function getConfig() {
  const schema = getSchema();
  const result = {};
  for (const key of Object.keys(schema)) {
    result[key] = get(key);
  }
  return result;
}

/**
 * Re-load immediate-effect keys from the store (e.g. after PATCH).
 * Does not change startup snapshot. Call after updating the config document.
 */
async function refreshImmediateFromStore() {
  if (!initialized) return;
  const schema = getSchema();
  const immediateKeys = new Set(getImmediateKeys());
  let doc = null;
  try {
    doc = await Config.findRuntimeDoc();
  } catch (err) {
    logger.warn('Config service: refresh from store failed', { err: err.message });
    return;
  }
  for (const key of immediateKeys) {
    const meta = schema[key];
    if (!meta) continue;
    const storeVal = doc ? doc[key] : undefined;
    immediateValues[key] = resolveValue(key, storeVal, meta);
  }
}

/**
 * Reset state (for tests only). After reset, next get() uses env/default until init() called.
 */
function __resetForTests() {
  if (refreshIntervalId) {
    clearInterval(refreshIntervalId);
    refreshIntervalId = null;
  }
  initialized = false;
  startupSnapshot = {};
  immediateValues = {};
}

module.exports = {
  init,
  get,
  getConfig,
  refreshImmediateFromStore,
  __resetForTests
};
