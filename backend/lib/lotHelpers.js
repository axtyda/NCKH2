const Lot = require("../models/Lot");

/**
 * Get zone from lot by zone_id (string) or zoneID (ObjectId hex)
 */
function getZoneFromLot(lot, zoneId) {
  if (!lot || !lot.zones || !Array.isArray(lot.zones)) return null;
  const z = lot.zones.find(
    (zone) =>
      (zone.zone_id && zone.zone_id === zoneId) ||
      (zone.zoneID && zone.zoneID.toString() === zoneId)
  );
  return z || null;
}

/**
 * Get slot from zone by slot_id or slotNumber
 */
function getSlotFromZone(zone, slotId) {
  if (!zone || !zone.mapLayout || !Array.isArray(zone.mapLayout.slots))
    return null;
  const slots = zone.mapLayout.slots;
  const s = slots.find(
    (slot) =>
      (slot.slot_id && slot.slot_id === slotId) ||
      (slot.slotNumber && slot.slotNumber === slotId) ||
      (slot.slotID && slot.slotID.toString() === slotId)
  );
  return s || null;
}

/**
 * Resolve lot, zone, slot by lot_id, zone_id, slot_id
 */
async function resolveLotZoneSlot(lotId, zoneId, slotId) {
  const lot = await Lot.findOne({ lot_id: lotId }).lean();
  if (!lot) return { lot: null, zone: null, slot: null };
  const zone = getZoneFromLot(lot, zoneId);
  if (!zone) return { lot, zone: null, slot: null };
  const slot = getSlotFromZone(zone, slotId);
  return { lot, zone, slot };
}

/**
 * Resolve lot and zone only
 */
async function resolveLotZone(lotId, zoneId) {
  const lot = await Lot.findOne({ lot_id: lotId }).lean();
  if (!lot) return { lot: null, zone: null };
  const zone = getZoneFromLot(lot, zoneId);
  return { lot, zone: zone || null };
}

/**
 * Get effective zone_id for a zone (zone_id string or zoneID hex)
 */
function effectiveZoneId(zone) {
  return (zone && (zone.zone_id || (zone.zoneID && zone.zoneID.toString()))) || null;
}

/**
 * Get effective slot_id for a slot
 */
function effectiveSlotId(slot) {
  return (slot && (slot.slot_id || slot.slotNumber || (slot.slotID && slot.slotID.toString()))) || null;
}

/**
 * Resolve the floor number for a new zone based on the current lot and request body.
 * - If body.floor is a valid number, it is used as-is.
 * - If body.floor is missing and floorIntent is "auto-next-upper", use max(existingFloors) + 1 (or 1 if none).
 * - If body.floor is missing and floorIntent is "auto-next-lower", use min(existingFloors) - 1 (or -1 if none).
 * - Otherwise, fall back to 1 (backwards-compatible default).
 */
function resolveZoneFloor(lot, body) {
  if (body && typeof body.floor === "number" && Number.isInteger(body.floor)) {
    return body.floor;
  }

  const zones = (lot && Array.isArray(lot.zones)) ? lot.zones : [];
  const floors = zones
    .map((z) => (typeof z.floor === "number" && Number.isFinite(z.floor) ? z.floor : null))
    .filter((f) => f !== null);

  const hasFloors = floors.length > 0;
  const maxFloor = hasFloors ? Math.max(...floors) : 0;
  const minFloor = hasFloors ? Math.min(...floors) : 0;
   const hasNegative = floors.some((f) => f < 0);
  const intent = body && body.floorIntent;

  if (intent === "auto-next-upper") {
    return hasFloors ? maxFloor + 1 : 1;
  }

  if (intent === "auto-next-lower") {
    if (!hasFloors) {
      return -1;
    }
    if (!hasNegative) {
      return -1;
    }
    return minFloor - 1;
  }

  // Backwards-compatible default when no explicit floor or intent is provided.
  return 1;
}

/**
 * Normalize request position to slot schema { row, column }.
 * Accepts body.position as { x, y } (grid) or { row, column }. Maps x -> column, y -> row.
 * @returns {{ row: number, column: number } | null} null if invalid
 */
function normalizeSlotPosition(body) {
  if (!body || typeof body !== "object") return null;
  const p = body.position;
  if (p && typeof p === "object") {
    if (typeof p.row === "number" && typeof p.column === "number" && Number.isInteger(p.row) && Number.isInteger(p.column)) {
      return { row: p.row, column: p.column };
    }
    if (typeof p.x === "number" && typeof p.y === "number" && Number.isInteger(p.x) && Number.isInteger(p.y)) {
      return { row: p.y, column: p.x };
    }
  }
  return null;
}

/**
 * Check if a new slot can be added to the zone: lot capacity and no duplicate grid position.
 * Per-zone capacity = slot count in zone bounded by lot capacity (total slots in lot must not exceed lot.capacity).
 * @param {object} lot - Lot document (with zones)
 * @param {object} zone - Zone object (from getZoneFromLot)
 * @param {{ row: number, column: number }} position - Normalized position
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function canAddSlotToZone(lot, zone, position) {
  if (!lot || !zone) return { ok: false, reason: "Lot or zone not found" };
  const capacity = typeof lot.capacity === "number" && Number.isInteger(lot.capacity) ? lot.capacity : 0;
  const slotsInLot = (lot.zones || []).reduce(
    (sum, z) => sum + ((z.mapLayout && z.mapLayout.slots) || []).length,
    0
  );
  if (slotsInLot >= capacity) {
    return { ok: false, reason: "Lot capacity reached" };
  }
  const existingSlots = (zone.mapLayout && zone.mapLayout.slots) || [];
  const hasConflict = existingSlots.some(
    (s) => s.position && s.position.row === position.row && s.position.column === position.column
  );
  if (hasConflict) {
    return { ok: false, reason: "Slot already exists at this grid position in the zone" };
  }
  return { ok: true };
}

module.exports = {
  getZoneFromLot,
  getSlotFromZone,
  resolveLotZoneSlot,
  resolveLotZone,
  effectiveZoneId,
  effectiveSlotId,
  resolveZoneFloor,
  normalizeSlotPosition,
  canAddSlotToZone,
};
