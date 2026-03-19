import { authorizedAdminFetch, getCurrentUserRole, getAdminAccessToken } from "./adminAuthService";

// All runtime config keys supported by the backend schema (see backend/lib/configSchema.js).
// UI renders them in grouped tiers (operational / restart-required / sensitive).
const RUNTIME_KEYS = [
  // --- Immediate (hot-change) ---
  "rate_per_hour",
  "max_membership_covered_hours",
  "bill_prefer_fixed_when_both",
  "anpr_confidence_threshold",
  "session_completion_mode",
  "pagination_max_limit",
  "session_stuck_threshold_hours",
  "gate_open_duration_ms",
  "default_guest_user_id",
  "membership_payment_method",

  // --- Restart required ---
  "session_rate_limit_window_ms",
  "session_rate_limit_max",
  "admin_login_rate_limit_window_ms",
  "admin_login_rate_limit_max",
  "mqtt_enabled",
  "port",
  "node_env",
  "mongodb_uri",
  "mongodb_uri_test",
  "cors_origins",
  "frontend_url",
  "mqtt_broker_url",
  "slot_occupancy_history_ttl_days",
  "device_telemetry_sample_interval_ms",
  "sepay_base_url",
  "sepay_return_url",

  // --- Auth re-confirm required ---
  "jwt_secret",
  "user_access_token_ttl_minutes",
  "user_refresh_token_ttl_days",
  "admin_access_token_ttl_minutes",
  "admin_refresh_token_ttl_days",
  "sepay_merchant_id",
  "sepay_secret_key",
  "sepay_webhook_secret",
];

const SENSITIVE_KEYS = new Set([
  // Marked sensitive in backend/lib/configSchema.js => masked in GET /api/config.
  "mongodb_uri",
  "mongodb_uri_test",
  "jwt_secret",
  "sepay_merchant_id",
  "sepay_secret_key",
  "sepay_webhook_secret",
]);

const RUNTIME_FIELD_META = {
  // --- Immediate ---
  rate_per_hour: { label: "Rate per hour", type: "number" },
  max_membership_covered_hours: { label: "Max membership covered hours", type: "number" },
  bill_prefer_fixed_when_both: { label: "Prefer fixed billing when both available", type: "boolean" },
  anpr_confidence_threshold: { label: "ANPR confidence threshold", type: "number" },
  session_completion_mode: { label: "Session completion mode", type: "select", options: ["operator", "kiosk"] },
  pagination_max_limit: { label: "Pagination max limit", type: "number" },
  session_stuck_threshold_hours: { label: "Session stuck threshold hours", type: "number" },
  gate_open_duration_ms: { label: "Gate open duration (ms)", type: "number" },
  default_guest_user_id: { label: "Default guest user id", type: "string" },
  membership_payment_method: {
    label: "Membership payment method",
    type: "select",
    options: ["card", "qr", "nfc", "visa", "local_bank"],
  },

  // --- Restart required ---
  session_rate_limit_window_ms: { label: "Session rate limit window (ms)", type: "number" },
  session_rate_limit_max: { label: "Session rate limit max", type: "number" },
  admin_login_rate_limit_window_ms: { label: "Admin login rate limit window (ms)", type: "number" },
  admin_login_rate_limit_max: { label: "Admin login rate limit max", type: "number" },
  mqtt_enabled: { label: "MQTT enabled", type: "boolean" },
  port: { label: "Backend port", type: "number" },
  node_env: { label: "Node environment", type: "select", options: ["development", "production", "test"] },
  mongodb_uri: { label: "MongoDB URI", type: "password", sensitive: true },
  mongodb_uri_test: { label: "MongoDB URI (test)", type: "password", sensitive: true },
  cors_origins: { label: "CORS origins (comma-separated)", type: "string" },
  frontend_url: { label: "Frontend URL", type: "string" },
  mqtt_broker_url: { label: "MQTT broker URL", type: "string" },
  slot_occupancy_history_ttl_days: { label: "Slot occupancy history TTL (days)", type: "number" },
  device_telemetry_sample_interval_ms: { label: "Device telemetry sample interval (ms)", type: "number" },
  sepay_base_url: { label: "SePay base URL", type: "string" },
  sepay_return_url: { label: "SePay return URL", type: "string" },

  // --- Auth re-confirm required ---
  jwt_secret: { label: "JWT secret", type: "password", sensitive: true },
  user_access_token_ttl_minutes: { label: "User access token TTL (minutes)", type: "number" },
  user_refresh_token_ttl_days: { label: "User refresh token TTL (days)", type: "number" },
  admin_access_token_ttl_minutes: { label: "Admin access token TTL (minutes)", type: "number" },
  admin_refresh_token_ttl_days: { label: "Admin refresh token TTL (days)", type: "number" },
  sepay_merchant_id: { label: "SePay merchant id", type: "password", sensitive: true },
  sepay_secret_key: { label: "SePay secret key", type: "password", sensitive: true },
  sepay_webhook_secret: { label: "SePay webhook secret", type: "password", sensitive: true },
};

export async function getMySettings() {
  const body = await authorizedAdminFetch("/api/settings/me", { method: "GET" });
  return body?.data || { theme: "system" };
}

export async function updateMySettings(input) {
  const body = await authorizedAdminFetch("/api/settings/me", {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return body?.data || { theme: "system" };
}

export async function getRuntimeConfig({ revealSensitive = false, adminPassword } = {}) {
  const url = revealSensitive ? "/api/config?revealSecrets=true" : "/api/config";
  const headers = revealSensitive
    ? {
        // Used by backend to verify admin password before returning real secret values.
        "x-admin-password": adminPassword,
      }
    : {};

  const body = await authorizedAdminFetch(url, { method: "GET", headers });

  const editable = {};
  const envEditable = {};
  const envPreview = body?.env || {};
  for (const key of RUNTIME_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      editable[key] = body[key];
    }
    if (Object.prototype.hasOwnProperty.call(envPreview, key)) {
      envEditable[key] = envPreview[key];
    }
  }

  // Backward compatible: if backend hasn't returned env preview yet,
  // fall back to effective values so UI still works.
  const finalEnvEditable = Object.keys(envEditable).length ? envEditable : editable;

  return { editable, envEditable: finalEnvEditable, effects: body.effects || {} };
}

export async function patchRuntimeConfig(input) {
  return authorizedAdminFetch("/api/config", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function coerceRuntimeInput(key, rawValue) {
  const meta = RUNTIME_FIELD_META[key];
  if (!meta) return rawValue;
  if (meta.type === "number") return Number(rawValue);
  if (meta.type === "boolean") return Boolean(rawValue);
  return rawValue;
}

export { RUNTIME_KEYS, RUNTIME_FIELD_META, SENSITIVE_KEYS };
export { getCurrentUserRole, getAdminAccessToken };

