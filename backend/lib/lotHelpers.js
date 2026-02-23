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

module.exports = {
  getZoneFromLot,
  getSlotFromZone,
  resolveLotZoneSlot,
  resolveLotZone,
  effectiveZoneId,
  effectiveSlotId,
};
