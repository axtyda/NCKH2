const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const RUNTIME_KEYS = [
  "rate_per_hour",
  "max_membership_covered_hours",
  "bill_prefer_fixed_when_both",
  "anpr_confidence_threshold",
  "session_completion_mode",
  "pagination_max_limit",
  "session_stuck_threshold_hours",
  "gate_open_duration_ms",
  "membership_payment_method",
];

const RUNTIME_FIELD_META = {
  rate_per_hour: { label: "Rate per hour", type: "number" },
  max_membership_covered_hours: { label: "Max membership covered hours", type: "number" },
  bill_prefer_fixed_when_both: { label: "Prefer fixed billing when both available", type: "boolean" },
  anpr_confidence_threshold: { label: "ANPR confidence threshold", type: "number" },
  session_completion_mode: { label: "Session completion mode", type: "select", options: ["operator", "kiosk"] },
  pagination_max_limit: { label: "Pagination max limit", type: "number" },
  session_stuck_threshold_hours: { label: "Session stuck threshold hours", type: "number" },
  gate_open_duration_ms: { label: "Gate open duration (ms)", type: "number" },
  membership_payment_method: { label: "Membership payment method", type: "select", options: ["card", "qr", "nfc", "visa", "local_bank"] },
};

function getStoredToken() {
  return (
    localStorage.getItem("accessToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("token") ||
    sessionStorage.getItem("accessToken") ||
    sessionStorage.getItem("authToken") ||
    sessionStorage.getItem("token") ||
    ""
  );
}

function getHeaders(withJson = true) {
  const token = getStoredToken();
  return {
    ...(withJson ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function parseJson(res) {
  return res.json().catch(() => ({}));
}

export function getCurrentUserRole() {
  const token = getStoredToken();
  if (!token) return null;
  const [, payloadPart] = token.split(".");
  if (!payloadPart) return null;
  try {
    const payload = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role || null;
  } catch {
    return null;
  }
}

export async function getMySettings() {
  const res = await fetch(`${API_BASE_URL}/api/settings/me`, {
    method: "GET",
    headers: getHeaders(false),
  });
  const body = await parseJson(res);
  if (!res.ok) throw new Error(body.message || `Failed to load personal settings (${res.status})`);
  return body.data || { theme: "system" };
}

export async function updateMySettings(input) {
  const res = await fetch(`${API_BASE_URL}/api/settings/me`, {
    method: "PUT",
    headers: getHeaders(true),
    body: JSON.stringify(input),
  });
  const body = await parseJson(res);
  if (!res.ok) throw new Error(body.message || `Failed to save personal settings (${res.status})`);
  return body.data || { theme: "system" };
}

export async function getRuntimeConfig() {
  const res = await fetch(`${API_BASE_URL}/api/config`, {
    method: "GET",
    headers: getHeaders(false),
  });
  const body = await parseJson(res);
  if (!res.ok) throw new Error(body.message || `Failed to load runtime config (${res.status})`);

  const editable = {};
  for (const key of RUNTIME_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      editable[key] = body[key];
    }
  }

  return { editable, effects: body.effects || {} };
}

export async function patchRuntimeConfig(input) {
  const res = await fetch(`${API_BASE_URL}/api/config`, {
    method: "PATCH",
    headers: getHeaders(true),
    body: JSON.stringify(input),
  });
  const body = await parseJson(res);
  if (!res.ok) throw new Error(body.message || `Failed to save runtime config (${res.status})`);
  return body;
}

export function coerceRuntimeInput(key, rawValue) {
  const meta = RUNTIME_FIELD_META[key];
  if (!meta) return rawValue;
  if (meta.type === "number") return Number(rawValue);
  if (meta.type === "boolean") return Boolean(rawValue);
  return rawValue;
}

export { RUNTIME_KEYS, RUNTIME_FIELD_META };

