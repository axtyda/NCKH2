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

/** GET /api/memberships — list all membership plans */
export async function getAllMemberships() {
  const res = await fetch(`${API_BASE}/api/memberships`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /api/memberships/:id — get membership by id */
export async function getMembershipById(id) {
  const res = await fetch(`${API_BASE}/api/memberships/${encodeURIComponent(id)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}
