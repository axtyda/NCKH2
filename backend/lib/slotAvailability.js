/**
 * Shared available-slots logic for Guidance and Kiosk.
 * Filters slots by availability (not occupied; available or reserved with expired TTL).
 */
const { effectiveZoneId, effectiveSlotId } = require("./lotHelpers");

/**
 * Check if a slot is available: !isOccupied AND (status available OR reserved with expired TTL).
 * Treats status undefined/null as available; reserved_until < now as available.
 */
function isSlotAvailable(s) {
  if (s.isOccupied === true) return false;
  const status = s.status === undefined || s.status === null ? "available" : s.status;
  if (status === "available") return true;
  if (status === "reserved") {
    const until = s.reserved_until;
    return !until || until < new Date();
  }
  return false;
}

/**
 * Get available slots from a lot document.
 *
 * @param {Object} lot - Lot document (lean)
 * @param {Object} filters - { zone_id?, slot_type?, floor? }
 * @param {Object} options - { groupByZone: boolean } (default true for Guidance shape)
 * @returns {Object} groupByZone: { zones: [...] }; !groupByZone: { slots: [...] }
 */
function getAvailableSlotsFromLot(lot, filters = {}, options = {}) {
  const { zone_id, slot_type, floor } = filters;
  const { groupByZone = true } = options;

  let zones = lot.zones || [];
  if (zone_id) {
    zones = zones.filter(
      (z) => z.zone_id === zone_id || (z.zoneID && z.zoneID.toString() === zone_id)
    );
  }
  if (floor != null) {
    zones = zones.filter((z) => z.floor === parseInt(floor, 10));
  }

  if (groupByZone) {
    const byZone = [];
    for (const zone of zones) {
      const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
      const available = slots
        .filter(isSlotAvailable)
        .filter((s) => !slot_type || (s.slot_type || "regular") === slot_type)
        .map((s) => ({
          slot_id: effectiveSlotId(s) || s.slotNumber,
          slot_number: s.slotNumber,
          slot_type: s.slot_type || "regular",
          position: s.position,
        }));
      byZone.push({
        zone_id: effectiveZoneId(zone),
        zone_name: zone.zoneName,
        floor: zone.floor,
        available_count: available.length,
        slots: available,
      });
    }
    return { zones: byZone };
  }

  const flatSlots = [];
  for (const zone of zones) {
    const zoneSlots = (zone.mapLayout && zone.mapLayout.slots) || [];
    const effectiveZoneIdVal = effectiveZoneId(zone);
    for (const s of zoneSlots) {
      if (!isSlotAvailable(s)) continue;
      if (slot_type && (s.slot_type || "regular") !== slot_type) continue;
      flatSlots.push({
        slot_id: effectiveSlotId(s) || s.slotNumber,
        slot_number: s.slotNumber,
        slot_type: s.slot_type || "regular",
        zone_id: effectiveZoneIdVal,
        zone_name: zone.zoneName,
        floor: zone.floor,
        position: s.position,
      });
    }
  }
  return { slots: flatSlots };
}

module.exports = {
  getAvailableSlotsFromLot,
  isSlotAvailable,
};
