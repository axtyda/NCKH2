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

/** POST /api/devices — create a new device */
export async function createDevice(data) {
  const res = await fetch(`${API_BASE}/api/devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** GET /api/devices — list devices with filters */
export async function getAllDevices(params = {}) {
  const query = new URLSearchParams();
  if (params.page) query.set('page', params.page);
  if (params.limit) query.set('limit', params.limit);
  if (params.status) query.set('status', params.status);
  if (params.kind) query.set('kind', params.kind);
  if (params.lot_id) query.set('lot_id', params.lot_id);
  if (params.zone_id) query.set('zone_id', params.zone_id);
  const qs = query.toString();
  const res = await fetch(`${API_BASE}/api/devices${qs ? `?${qs}` : ''}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** GET /api/devices/:device_id */
export async function getDeviceById(deviceId) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** PUT /api/devices/:device_id — update device */
export async function updateDevice(deviceId, data) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

/** DELETE /api/devices/:device_id */
export async function deleteDevice(deviceId) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}

/** POST /api/devices/:device_id/pair — pair device to target */
export async function pairDevice(deviceId, targetData) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(targetData),
  });
  return handleResponse(res);
}

/** POST /api/devices/:device_id/control — send control command */
export async function controlDevice(deviceId, commandData) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}/control`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(commandData),
  });
  return handleResponse(res);
}

/** GET /api/devices/:device_id/status — health check */
export async function getDeviceStatus(deviceId) {
  const res = await fetch(`${API_BASE}/api/devices/${encodeURIComponent(deviceId)}/status`, {
    headers: {},
    credentials: 'include',
  });
  return handleResponse(res);
}
