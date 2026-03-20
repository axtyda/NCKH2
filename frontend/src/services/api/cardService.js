const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const listGuestCards = async () => {
  const res = await fetch(`${API_BASE}/api/cards/guest`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
};

export const listMembershipCards = async () => {
  const res = await fetch(`${API_BASE}/api/cards/membership`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
};
