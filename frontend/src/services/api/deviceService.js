import { authorizedAdminFetch } from '../adminAuthService';

/** POST /api/devices — create a new device */
export async function createDevice(data) {
  return authorizedAdminFetch('/api/devices', {
    method: 'POST',
    body: JSON.stringify(data),
  });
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
  return authorizedAdminFetch(`/api/devices${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

/** GET /api/devices/:device_id */
export async function getDeviceById(deviceId) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
    method: 'GET',
  });
}

/** PUT /api/devices/:device_id — update device */
export async function updateDevice(deviceId, data) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

/** DELETE /api/devices/:device_id */
export async function deleteDevice(deviceId) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
  });
}

/** POST /api/devices/:device_id/pair — pair device to target */
export async function pairDevice(deviceId, targetData) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}/pair`, {
    method: 'POST',
    body: JSON.stringify(targetData),
  });
}

/** POST /api/devices/:device_id/control — send control command */
export async function controlDevice(deviceId, commandData) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}/control`, {
    method: 'POST',
    body: JSON.stringify(commandData),
  });
}

/** GET /api/devices/:device_id/status — health check */
export async function getDeviceStatus(deviceId) {
  return authorizedAdminFetch(`/api/devices/${encodeURIComponent(deviceId)}/status`, {
    method: 'GET',
  });
}
