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

/** GET /SystemLog/getAllSystemLog — list audit logs with pagination */
export async function getAllSystemLogs(params = {}) {
  const query = new URLSearchParams();
  if (params.page) query.set('page', params.page);
  if (params.limit) query.set('limit', params.limit);
  const qs = query.toString();
  const res = await fetch(`${API_BASE}/SystemLog/getAllSystemLog${qs ? `?${qs}` : ''}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /SystemLog/getSystemLog/:id — get single log detail */
export async function getSystemLogById(id) {
  const res = await fetch(`${API_BASE}/SystemLog/getSystemLog/${encodeURIComponent(id)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}
