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
 * GET /api/lots/:lot_id/zones — list all zones for a lot.
 */
export async function getZones(lotId) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones`,
    { headers: {}, credentials: 'include' }
  );
  return handleResponse(res);
}

/**
 * GET /api/lots/:lot_id/zones/:zone_id — get a single zone.
 */
export async function getZoneById(lotId, zoneId) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    { headers: {}, credentials: 'include' }
  );
  return handleResponse(res);
}

/**
 * POST /api/lots/:lot_id/zones — create a new zone.
 */
export async function createZone(lotId, data) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    }
  );
  return handleResponse(res);
}

/**
 * PUT /api/lots/:lot_id/zones/:zone_id — update zone metadata.
 */
export async function updateZone(lotId, zoneId, data) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    }
  );
  return handleResponse(res);
}

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/layout — full layout replacement.
 */
export async function updateZoneLayout(lotId, zoneId, layoutData) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}/layout`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(layoutData),
    }
  );
  return handleResponse(res);
}

/**
 * DELETE /api/lots/:lot_id/zones/:zone_id — delete a zone.
 */
export async function deleteZone(lotId, zoneId) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}`,
    {
      method: 'DELETE',
      headers: {},
      credentials: 'include',
    }
  );
  return handleResponse(res);
}

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id â€” update slot metadata/state.
 */
export async function updateSlot(lotId, zoneId, slotId, data) {
  const res = await fetch(
    `${API_BASE}/api/lots/${encodeURIComponent(lotId)}/zones/${encodeURIComponent(zoneId)}/slots/${encodeURIComponent(slotId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    }
  );
  return handleResponse(res);
}
