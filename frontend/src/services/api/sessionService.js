const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';



async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function fetchWithTimeout(url, options = {}, { timeoutMs = 0, timeoutMessage } = {}) {
  if (!timeoutMs || typeof AbortController === 'undefined') {
    return fetch(url, options);
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeoutError = new Error(timeoutMessage || 'Request timed out');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

/** GET /api/sessions — list sessions with filters */
export async function getAllSessions(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.user_id) query.set('user_id', params.user_id);
  if (params.lot_id) query.set('lot_id', params.lot_id);
  if (params.page) query.set('page', params.page);
  if (params.limit) query.set('limit', params.limit);
  if (params.sort_by) query.set('sort_by', params.sort_by);
  if (params.sort_order) query.set('sort_order', params.sort_order);
  const qs = query.toString();
  const res = await fetch(`${API_BASE}/api/sessions${qs ? `?${qs}` : ''}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /api/sessions/lookup-by-rfid — find ongoing session by RFID */
export async function lookupByRfid(rfid, lotId) {
  const query = new URLSearchParams({ rfid });
  if (lotId) query.set('lot_id', lotId);
  const res = await fetch(`${API_BASE}/api/sessions/lookup-by-rfid?${query}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** POST /api/sessions/entry — unified entry (auto detect guest/member) */
export async function unifiedEntry(data, options = {}) {
  const res = await fetchWithTimeout(`${API_BASE}/api/sessions/entry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  }, {
    timeoutMs: options.timeoutMs || 0,
    timeoutMessage: options.timeoutMessage || 'Session creation timed out',
  });
  return handleResponse(res);
}

/** POST /api/sessions/guest-entry — explicit guest entry */
export async function guestEntry(data) {
  const res = await fetch(`${API_BASE}/api/sessions/guest-entry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** GET /api/sessions/:session_id — get session detail */
export async function getSessionById(sessionId) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /api/sessions/:session_id/estimate-bill — running estimate */
export async function estimateBill(sessionId) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/estimate-bill`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** POST /api/sessions/:session_id/calculate-bill — calculate exit bill */
export async function calculateBill(sessionId, data = {}) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/calculate-bill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** POST /api/sessions/:session_id/payment — process payment */
export async function processPayment(sessionId, data) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** POST /api/sessions/:session_id/complete — complete session */
export async function completeSession(sessionId) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  return handleResponse(res);
}

/** POST /api/sessions/:session_id/exit — atomic exit (bill+pay+complete) */
export async function exitFlow(sessionId, data) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/exit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** POST /api/sessions/:session_id/exit-override — admin force-end */
export async function exitOverride(sessionId, data) {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}/exit-override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}
