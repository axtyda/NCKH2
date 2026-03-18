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

/** GET /users — list all users */
export async function listUsers() {
  const res = await fetch(`${API_BASE}/users`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /users/:uid — get user by user_id */
export async function getUserById(uid) {
  const res = await fetch(`${API_BASE}/users/${encodeURIComponent(uid)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** POST /users/:uid/grant-membership — grant membership and optionally assign RFID
 *  Body: { plan, rfid?, start_date?, end_date? }
 */
export async function grantMembership(uid, data) {
  const res = await fetch(`${API_BASE}/users/${encodeURIComponent(uid)}/grant-membership`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** POST /users/:uid/assign-rfid — assign RFID card to user
 *  Body: { rfid }
 */
export async function assignRfid(uid, rfid) {
  const res = await fetch(`${API_BASE}/users/${encodeURIComponent(uid)}/assign-rfid`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ rfid }),
  });
  return handleResponse(res);
}
