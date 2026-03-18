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
