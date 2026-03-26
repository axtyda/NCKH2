import { authorizedAdminFetch } from '../adminAuthService';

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
  return authorizedAdminFetch(`/api/lots${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

/**
 * GET /api/lots/:lot_id — fetch a single lot.
 */
export async function getLotById(lotId) {
  return authorizedAdminFetch(`/api/lots/${encodeURIComponent(lotId)}`, { method: 'GET' });
}

/**
 * POST /api/lots — create a new lot.
 * @param {{ lotName: string, address: string, capacity: number }} data
 */
export async function createLot(data) {
  return authorizedAdminFetch('/api/lots', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/**
 * PUT /api/lots/:lot_id — update an existing lot.
 * @param {string} lotId
 * @param {{ lotName?: string, address?: string, capacity?: number }} data
 */
export async function updateLot(lotId, data) {
  return authorizedAdminFetch(`/api/lots/${encodeURIComponent(lotId)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

/**
 * DELETE /api/lots/:lot_id — archive (soft-delete) a lot.
 * @param {string} lotId
 */
export async function deleteLot(lotId) {
  return authorizedAdminFetch(`/api/lots/${encodeURIComponent(lotId)}`, {
    method: 'DELETE',
  });
}
