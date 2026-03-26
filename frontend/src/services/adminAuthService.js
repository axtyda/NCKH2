const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const ACCESS_TOKEN_KEY = "adminAccessToken";
const REFRESH_TOKEN_KEY = "adminRefreshToken";

function getStorage() {
  if (typeof localStorage !== "undefined" && typeof localStorage.getItem === "function") {
    return localStorage;
  }
  return null;
}

function getSessionStorageSafe() {
  if (typeof sessionStorage !== "undefined" && typeof sessionStorage.getItem === "function") {
    return sessionStorage;
  }
  return null;
}

function readLegacyAccessToken() {
  const storage = getStorage();
  const session = getSessionStorageSafe();
  return (
    storage?.getItem("accessToken") ||
    storage?.getItem("authToken") ||
    storage?.getItem("token") ||
    session?.getItem("accessToken") ||
    session?.getItem("authToken") ||
    session?.getItem("token") ||
    ""
  );
}

let currentAccessToken = getStorage()?.getItem(ACCESS_TOKEN_KEY) || readLegacyAccessToken();
let currentRefreshToken = getStorage()?.getItem(REFRESH_TOKEN_KEY) || "";
let refreshPromise = null;
let unauthorizedHandler = null;

function writeTokens(accessToken, refreshToken) {
  const storage = getStorage();
  const session = getSessionStorageSafe();
  currentAccessToken = accessToken || "";
  currentRefreshToken = refreshToken || "";

  if (storage && currentAccessToken) {
    storage.setItem(ACCESS_TOKEN_KEY, currentAccessToken);
    // Keep legacy key in sync for existing modules/session continuity.
    storage.setItem("accessToken", currentAccessToken);
    storage.setItem("authToken", currentAccessToken);
    storage.setItem("token", currentAccessToken);
  } else {
    storage?.removeItem(ACCESS_TOKEN_KEY);
    storage?.removeItem("accessToken");
    storage?.removeItem("authToken");
    storage?.removeItem("token");
    session?.removeItem("accessToken");
    session?.removeItem("authToken");
    session?.removeItem("token");
  }

  if (storage && currentRefreshToken) storage.setItem(REFRESH_TOKEN_KEY, currentRefreshToken);
  else storage?.removeItem(REFRESH_TOKEN_KEY);
}

export function clearAdminSession() {
  writeTokens("", "");
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

export function getAdminAccessToken() {
  if (!currentAccessToken) {
    currentAccessToken = readLegacyAccessToken();
  }
  return currentAccessToken;
}

export function getCurrentUserRole() {
  const token = getAdminAccessToken();
  if (!token) return null;
  const [, payloadPart] = token.split(".");
  if (!payloadPart) return null;
  try {
    const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const decoded =
      typeof atob === "function"
        ? atob(normalized)
        : typeof Buffer !== "undefined"
          ? Buffer.from(normalized, "base64").toString("utf8")
          : "";
    const payload = JSON.parse(decoded);
    return payload.role || null;
  } catch {
    return null;
  }
}

async function parseJson(res) {
  return res.json().catch(() => ({}));
}

function buildAuthorizedHeaders(baseHeaders = {}, body) {
  const nextHeaders = { ...baseHeaders };

  if (body && !(body instanceof FormData) && !nextHeaders["Content-Type"]) {
    nextHeaders["Content-Type"] = "application/json";
  }

  if (!currentAccessToken) {
    currentAccessToken = readLegacyAccessToken();
  }

  if (currentAccessToken) {
    nextHeaders.Authorization = `Bearer ${currentAccessToken}`;
  } else {
    delete nextHeaders.Authorization;
  }

  return nextHeaders;
}

export async function loginAdmin(payload) {
  const res = await fetch(`${API_BASE_URL}/api/admins/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await parseJson(res);
  if (!res.ok || !body?.success || !body?.data?.token) {
    throw new Error(body?.message || `Login failed (${res.status})`);
  }

  const accessToken = body.data.accessToken || body.data.token;
  const refreshToken = body.data.refreshToken || "";
  writeTokens(accessToken, refreshToken);
  return body.data;
}

export async function refreshAdminSession() {
  if (!currentRefreshToken) return null;

  const res = await fetch(`${API_BASE_URL}/api/admins/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: currentRefreshToken }),
  });
  const body = await parseJson(res);

  if (!res.ok || !body?.success || !body?.data?.token) {
    clearAdminSession();
    unauthorizedHandler?.();
    const error = new Error(body?.message || `Refresh failed (${res.status})`);
    error.status = res.status;
    throw error;
  }

  const accessToken = body.data.accessToken || body.data.token;
  const refreshToken = body.data.refreshToken || "";
  writeTokens(accessToken, refreshToken);
  return body.data;
}

export async function authorizedAdminFetch(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;

  const doRequest = async () => {
    const res = await fetch(url, {
      ...options,
      headers: buildAuthorizedHeaders(options.headers, options.body),
    });
    const body = await parseJson(res);
    if (!res.ok) {
      const error = new Error(body?.message || `Request failed (${res.status})`);
      error.status = res.status;
      error.body = body;
      throw error;
    }
    return body;
  };

  try {
    return await doRequest();
  } catch (err) {
    if (err?.status === 401 && currentRefreshToken) {
      if (!refreshPromise) {
        refreshPromise = refreshAdminSession().finally(() => {
          refreshPromise = null;
        });
      }
      await refreshPromise;
      return doRequest();
    }
    throw err;
  }
}
