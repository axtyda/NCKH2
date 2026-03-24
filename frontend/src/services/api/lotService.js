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

/**
 * GET /api/lots — fetch all lots (paginated).
 * @param {{ page?: number, limit?: number, status?: string }} params
 */
export async function getAllLots(params = {}) {
  const query = new URLSearchParams();
  if (params.page) query.set('page', params.page);
  if (params.limit) query.set('limit', params.limit);
  if (params.status) query.set('status', params.status);
  const qs = query.toString();
  const url = `${API_BASE}/api/lots${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/**
 * GET /api/lots/:lot_id — fetch a single lot.
 */
export async function getLotById(lotId) {
  const res = await fetch(`${API_BASE}/api/lots/${encodeURIComponent(lotId)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/**
 * POST /api/lots — create a new lot.
 * @param {{ lotName: string, address: string, capacity: number }} data
 */
export async function createLot(data) {
  const res = await fetch(`${API_BASE}/api/lots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/**
 * PUT /api/lots/:lot_id — update an existing lot.
 * @param {string} lotId
 * @param {{ lotName?: string, address?: string, capacity?: number }} data
 */
export async function updateLot(lotId, data) {
  const res = await fetch(`${API_BASE}/api/lots/${encodeURIComponent(lotId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/**
 * DELETE /api/lots/:lot_id — archive (soft-delete) a lot.
 * @param {string} lotId
 */
export async function deleteLot(lotId) {
  const res = await fetch(`${API_BASE}/api/lots/${encodeURIComponent(lotId)}`, {
    method: 'DELETE',
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}
