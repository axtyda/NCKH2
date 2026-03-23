/**
 * Runtime config schema: all keys with type, effect, and masking.
 * Used by config service (merge/validation), Config model, and GET/PATCH API.
 * Single source of truth for: key set, types, allowed values, effect, sensitive.
 *
 * Effect types:
 * - immediate: read from store (cached); change takes effect within cache TTL.
 * - restart_required: read once at startup; change takes effect after restart.
 * - auth_reconfirm_required: read at startup; after change + restart, tokens invalid.
 *
 * Keys not listed here are not accepted in the config store or PATCH.
 * Script/seed-only vars (SEED_*, AUTH_HEADER, BASE_URL) are env-only and excluded.
 */

const EFFECT = {
  IMMEDIATE: 'immediate',
  RESTART_REQUIRED: 'restart_required',
  AUTH_RECONFIRM_REQUIRED: 'auth_reconfirm_required'
};

/** Schema entry: { type, effect, sensitive?, default?, enum? } */
const SCHEMA = {
  // --- Immediate (hot-change) ---
  rate_per_hour: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 10000
  },
  max_membership_covered_hours: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 0
  },
  bill_prefer_fixed_when_both: {
    type: 'boolean',
    effect: EFFECT.IMMEDIATE,
    default: true
  },
  anpr_confidence_threshold: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 0.8
  },
  session_completion_mode: {
    type: 'string',
    effect: EFFECT.IMMEDIATE,
    enum: ['operator', 'kiosk'],
    default: 'operator'
  },
  pagination_max_limit: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 100
  },
  // Rate limiters read config at middleware load time; restart required for changes.
  session_rate_limit_window_ms: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 60000
  },
  session_rate_limit_max: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 60
  },
  admin_login_rate_limit_window_ms: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 900000
  },
  admin_login_rate_limit_max: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 5
  },
  session_stuck_threshold_hours: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 24
  },
  gate_open_duration_ms: {
    type: 'number',
    effect: EFFECT.IMMEDIATE,
    default: 5000
  },
  // MQTT connect runs once at startup; restart required to enable/disable or change broker.
  mqtt_enabled: {
    type: 'boolean',
    effect: EFFECT.RESTART_REQUIRED,
    default: false
  },
  default_guest_user_id: {
    type: 'string',
    effect: EFFECT.IMMEDIATE,
    default: 'G0000000000'
  },
  /** SePay payment method for membership checkout (gateway methods only; e.g. qr, card). */
  membership_payment_method: {
    type: 'string',
    effect: EFFECT.IMMEDIATE,
    enum: ['card', 'qr', 'nfc', 'visa', 'local_bank'],
    default: 'qr'
  },

  // --- Restart required ---
  port: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 3000
  },
  node_env: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    enum: ['development', 'production', 'test'],
    default: 'development'
  },
  mongodb_uri: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    sensitive: true,
    default: 'mongodb://localhost:27017/NCKH'
  },
  mongodb_uri_test: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    sensitive: true,
    default: ''
  },
  cors_origins: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: ''
  },
  frontend_url: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: ''
  },
  mqtt_broker_url: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: 'mqtt://localhost:1883'
  },
  slot_occupancy_history_ttl_days: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 90
  },
  device_telemetry_sample_interval_ms: {
    type: 'number',
    effect: EFFECT.RESTART_REQUIRED,
    default: 60000
  },
  sepay_base_url: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: 'https://pgapi-sandbox.sepay.vn'
  },
  sepay_return_url: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: ''
  },
  mobile_app_deep_link_base: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: ''
  },
  expo_deep_link_base: {
    type: 'string',
    effect: EFFECT.RESTART_REQUIRED,
    default: ''
  },

  // --- Auth re-confirm required (also restart) ---
  jwt_secret: {
    type: 'string',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    sensitive: true,
    default: ''
  },
  user_access_token_ttl_minutes: {
    type: 'number',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    default: 60
  },
  user_refresh_token_ttl_days: {
    type: 'number',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    default: 30
  },
  admin_access_token_ttl_minutes: {
    type: 'number',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    default: 60
  },
  admin_refresh_token_ttl_days: {
    type: 'number',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    default: 30
  },
  sepay_merchant_id: {
    type: 'string',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    sensitive: true,
    default: ''
  },
  sepay_secret_key: {
    type: 'string',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    sensitive: true,
    default: ''
  },
  sepay_webhook_secret: {
    type: 'string',
    effect: EFFECT.AUTH_RECONFIRM_REQUIRED,
    sensitive: true,
    default: ''
  }
};

/** Env var name for each config key (for merge from process.env) */
const KEY_TO_ENV = {
  rate_per_hour: 'RATE_PER_HOUR',
  max_membership_covered_hours: 'MAX_MEMBERSHIP_COVERED_HOURS',
  bill_prefer_fixed_when_both: 'BILL_PREFER_FIXED_WHEN_BOTH',
  anpr_confidence_threshold: 'ANPR_CONFIDENCE_THRESHOLD',
  session_completion_mode: 'SESSION_COMPLETION_MODE',
  pagination_max_limit: 'PAGINATION_MAX_LIMIT',
  session_rate_limit_window_ms: 'SESSION_RATE_LIMIT_WINDOW_MS',
  session_rate_limit_max: 'SESSION_RATE_LIMIT_MAX',
  admin_login_rate_limit_window_ms: 'ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS',
  admin_login_rate_limit_max: 'ADMIN_LOGIN_RATE_LIMIT_MAX',
  session_stuck_threshold_hours: 'SESSION_STUCK_THRESHOLD_HOURS',
  gate_open_duration_ms: 'GATE_OPEN_DURATION_MS',
  mqtt_enabled: 'MQTT_ENABLED',
  default_guest_user_id: 'DEFAULT_GUEST_USER_ID',
  membership_payment_method: 'MEMBERSHIP_PAYMENT_METHOD',
  port: 'PORT',
  node_env: 'NODE_ENV',
  mongodb_uri: 'MONGODB_URI',
  mongodb_uri_test: 'MONGODB_URI_TEST',
  cors_origins: 'CORS_ORIGINS',
  frontend_url: 'FRONTEND_URL',
  mqtt_broker_url: 'MQTT_BROKER_URL',
  slot_occupancy_history_ttl_days: 'SLOT_OCCUPANCY_HISTORY_TTL_DAYS',
  device_telemetry_sample_interval_ms: 'DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS',
  sepay_base_url: 'SEPAY_BASE_URL',
  sepay_return_url: 'SEPAY_RETURN_URL',
  mobile_app_deep_link_base: 'MOBILE_APP_DEEP_LINK_BASE',
  expo_deep_link_base: 'EXPO_DEEP_LINK_BASE',
  jwt_secret: 'JWT_SECRET',
  sepay_merchant_id: 'SEPAY_MERCHANT_ID',
  sepay_secret_key: 'SEPAY_SECRET_KEY',
  sepay_webhook_secret: 'SEPAY_WEBHOOK_SECRET',
  user_access_token_ttl_minutes: 'USER_ACCESS_TOKEN_TTL_MINUTES',
  user_refresh_token_ttl_days: 'USER_REFRESH_TOKEN_TTL_DAYS',
  admin_access_token_ttl_minutes: 'ADMIN_ACCESS_TOKEN_TTL_MINUTES',
  admin_refresh_token_ttl_days: 'ADMIN_REFRESH_TOKEN_TTL_DAYS'
};

/** Keys that are masked in GET /api/config response */
function getSensitiveKeys() {
  return Object.entries(SCHEMA)
    .filter(([, meta]) => meta.sensitive === true)
    .map(([key]) => key);
}

/** Keys that require restart (restart_required or auth_reconfirm_required) */
function getRestartRequiredKeys() {
  return Object.entries(SCHEMA)
    .filter(([, meta]) =>
      meta.effect === EFFECT.RESTART_REQUIRED ||
      meta.effect === EFFECT.AUTH_RECONFIRM_REQUIRED
    )
    .map(([key]) => key);
}

/** Keys that require auth re-confirm after restart */
function getAuthReconfirmKeys() {
  return Object.entries(SCHEMA)
    .filter(([, meta]) => meta.effect === EFFECT.AUTH_RECONFIRM_REQUIRED)
    .map(([key]) => key);
}

/** Keys that are immediate-effect (read from store with cache) */
function getImmediateKeys() {
  return Object.entries(SCHEMA)
    .filter(([, meta]) => meta.effect === EFFECT.IMMEDIATE)
    .map(([key]) => key);
}

function getSchema() {
  return { ...SCHEMA };
}

function getDefaults() {
  const out = {};
  for (const [key, meta] of Object.entries(SCHEMA)) {
    if (meta.default !== undefined) out[key] = meta.default;
  }
  return out;
}

function isKeyInSchema(key) {
  return Object.prototype.hasOwnProperty.call(SCHEMA, key);
}

module.exports = {
  EFFECT,
  SCHEMA,
  KEY_TO_ENV,
  getSchema,
  getDefaults,
  getSensitiveKeys,
  getRestartRequiredKeys,
  getAuthReconfirmKeys,
  getImmediateKeys,
  isKeyInSchema
};
