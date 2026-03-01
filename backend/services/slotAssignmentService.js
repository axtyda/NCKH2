/**
 * Slot assignment service: atomic reservation of parking slots.
 * Finds available candidates, applies conditional Lot.updateOne per candidate;
 * retries with next candidate if another request won the race (modifiedCount === 0).
 */
const Lot = require("../models/Lot");
const { effectiveZoneId, effectiveSlotId } = require("../lib/lotHelpers");
const { slotArrayFilters } = require("../lib/lotConcurrency");

const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];
const PRIORITY_ORDER = ["disabled", "VIP", "electric", "regular", "compact", "motorcycle"];

const RESERVATION_TTL_MINUTES = parseInt(process.env.RESERVATION_TTL_MINUTES || "10", 10);
const TTL_MS = RESERVATION_TTL_MINUTES * 60 * 1000;

/**
 * Build arrayFilters for reserving a slot: zone+slot match AND slot must still be available.
 * Slot is available if: !isOccupied AND (status available OR (status reserved AND reserved_until < now)).
 */
function buildReservationArrayFilters(zone_id, slot_id) {
  const [zoneFilter, slotIdFilter] = slotArrayFilters(zone_id, slot_id);
  const now = new Date();
  const slotFilter = {
    $and: [
      slotIdFilter,
      { "s.isOccupied": { $ne: true } },
      {
        $or: [
          { "s.status": "available" },
          { "s.status": { $exists: false } },
          { "s.status": null },
          {
            $and: [
              { "s.status": "reserved" },
              {
                $or: [
                  { "s.reserved_until": { $exists: false } },
                  { "s.reserved_until": null },
                  { "s.reserved_until": { $lt: now } },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  return [zoneFilter, slotFilter];
}

/**
 * Check if a slot is available for assignment (not occupied; status available or reserved with expired TTL).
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
 * Assign a slot atomically. Finds candidates (available or reserved with expired TTL),
 * applies preferred_slot_type and load balancing, then conditional Lot.updateOne.
 * Retries with next candidate if modifiedCount === 0.
 *
 * @param {string} lot_id - Lot ID
 * @param {Object} options - { zone_id?, preferred_slot_type?, entry_gate_id?, user_id? }
 * @returns {Promise<{ slot_id, slot_number, zone_id, zone_name, floor, position, reserved_until } | null>}
 */
async function assignSlot(lot_id, options = {}) {
  const { zone_id, preferred_slot_type } = options;

  const lot = await Lot.findOne({ lot_id }).lean();
  if (!lot) return null;

  let zones = lot.zones || [];
  if (zone_id) {
    zones = zones.filter(
      (z) => z.zone_id === zone_id || (z.zoneID && z.zoneID.toString() === zone_id)
    );
  }

  const candidates = [];
  for (const zone of zones) {
    const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
    const effectiveZoneIdVal = effectiveZoneId(zone);
    for (const s of slots) {
      if (!isSlotAvailable(s)) continue;
      const st = s.slot_type || "regular";
      const priority = PRIORITY_ORDER.indexOf(st);
      candidates.push({
        slot_id: effectiveSlotId(s) || s.slotNumber,
        slot_number: s.slotNumber,
        slot_type: st,
        zone_id: effectiveZoneIdVal,
        zone_name: zone.zoneName,
        floor: zone.floor,
        position: s.position,
        priority: priority >= 0 ? priority : 99,
      });
    }
  }

  if (candidates.length === 0) return null;

  const preferred =
    preferred_slot_type && SLOT_TYPES.includes(preferred_slot_type)
      ? preferred_slot_type
      : "regular";
  const preferredCandidates = candidates.filter((c) => c.slot_type === preferred);
  const pool = preferredCandidates.length > 0 ? preferredCandidates : candidates;

  const byZone = {};
  pool.forEach((c) => {
    if (!byZone[c.zone_id]) byZone[c.zone_id] = [];
    byZone[c.zone_id].push(c);
  });
  const zoneIds = Object.keys(byZone);
  const orderedByLoad = zoneIds.sort(
    (a, b) => byZone[a].length - byZone[b].length
  );
  const orderedCandidates = orderedByLoad.flatMap((zid) => byZone[zid]);

  const reservedUntil = new Date(Date.now() + TTL_MS);

  for (const candidate of orderedCandidates) {
    const arrayFilters = buildReservationArrayFilters(
      candidate.zone_id,
      candidate.slot_id
    );

    const result = await Lot.updateOne(
      { lot_id },
      {
        $set: {
          "zones.$[z].mapLayout.slots.$[s].status": "reserved",
          "zones.$[z].mapLayout.slots.$[s].reserved_until": reservedUntil,
        },
      },
      { arrayFilters }
    );

    if (result.modifiedCount === 1) {
      return {
        slot_id: candidate.slot_id,
        slot_number: candidate.slot_number,
        slot_type: candidate.slot_type,
        zone_id: candidate.zone_id,
        zone_name: candidate.zone_name,
        floor: candidate.floor,
        position: candidate.position,
        reserved_until: reservedUntil,
      };
    }
  }

  return null;
}

module.exports = {
  assignSlot,
  isSlotAvailable,
  RESERVATION_TTL_MINUTES,
};
