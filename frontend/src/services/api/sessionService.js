import { authorizedAdminFetch } from '../adminAuthService';

async function authorizedFetchWithTimeout(path, options = {}, { timeoutMs = 0, timeoutMessage } = {}) {
  if (!timeoutMs || typeof AbortController === 'undefined') {
    return authorizedAdminFetch(path, options);
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await authorizedAdminFetch(path, { ...options, signal: controller.signal });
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

  return authorizedAdminFetch(`/api/sessions${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

/** GET /api/sessions/lookup-by-rfid — find ongoing session by RFID */
export async function lookupByRfid(rfid, lotId) {
  const query = new URLSearchParams({ rfid });
  if (lotId) query.set('lot_id', lotId);

  return authorizedAdminFetch(`/api/sessions/lookup-by-rfid?${query}`, {
    method: 'GET',
  });
}

/** POST /api/sessions/entry — unified entry (auto detect guest/member) */
export async function unifiedEntry(data, options = {}) {
  return authorizedFetchWithTimeout(
    '/api/sessions/entry',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
    {
      timeoutMs: options.timeoutMs || 0,
      timeoutMessage: options.timeoutMessage || 'Session creation timed out',
    }
  );
}

/** POST /api/sessions/guest-entry — explicit guest entry */
export async function guestEntry(data) {
  return authorizedAdminFetch('/api/sessions/guest-entry', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** GET /api/sessions/:session_id — get session detail */
export async function getSessionById(sessionId) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
  });
}

/** GET /api/sessions/:session_id/estimate-bill — running estimate */
export async function estimateBill(sessionId) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/estimate-bill`, {
    method: 'GET',
  });
}

/** POST /api/sessions/:session_id/calculate-bill — calculate exit bill */
export async function calculateBill(sessionId, data = {}) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/calculate-bill`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** POST /api/sessions/:session_id/payment — process payment */
export async function processPayment(sessionId, data) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/payment`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** POST /api/sessions/:session_id/complete — complete session */
export async function completeSession(sessionId) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/complete`, {
    method: 'POST',
  });
}

/** POST /api/sessions/:session_id/exit — atomic exit (bill+pay+complete) */
export async function exitFlow(sessionId, data) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/exit`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** POST /api/sessions/:session_id/exit-override — admin force-end */
export async function exitOverride(sessionId, data) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}/exit-override`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** PUT /api/sessions/:session_id — update session metadata */
export async function updateSession(sessionId, data) {
  return authorizedAdminFetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}
