import { authorizedAdminFetch } from '../adminAuthService';

/**
 * GET /api/lots/:lot_id/zones — list all zones for a lot.
 */
export async function getZones(lotId) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones`,
    { method: 'GET' }
  );
}

/**
 * GET /api/lots/:lot_id/zones/:zone_id — get a single zone.
 */
export async function getZoneById(lotId, zoneId) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    { method: 'GET' }
  );
}

/**
 * POST /api/lots/:lot_id/zones — create a new zone.
 */
export async function createZone(lotId, data) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    }
  );
}

/**
 * PUT /api/lots/:lot_id/zones/:zone_id — update zone metadata.
 */
export async function updateZone(lotId, zoneId, data) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    }
  );
}

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/layout — full layout replacement.
 */
export async function updateZoneLayout(lotId, zoneId, layoutData) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}/layout`,
    {
      method: 'PATCH',
      body: JSON.stringify(layoutData),
    }
  );
}

/**
 * DELETE /api/lots/:lot_id/zones/:zone_id — delete a zone.
 */
export async function deleteZone(lotId, zoneId) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    {
      method: 'DELETE',
    }
  );
}

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id â€” update slot metadata/state.
 */
export async function updateSlot(lotId, zoneId, slotId, data) {
  return authorizedAdminFetch(
    `/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}/slots/${encodeURIComponent(slotId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    }
  );
}
