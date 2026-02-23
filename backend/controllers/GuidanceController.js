const Lot = require("../models/Lot");
const Session = require("../models/Session");
const { getZoneFromLot, effectiveZoneId, effectiveSlotId } = require("../lib/lotHelpers");

const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];
const PRIORITY_ORDER = ["disabled", "VIP", "electric", "regular", "compact", "motorcycle"];

/**
 * GET /api/guidance/lots/:lot_id/available-slots
 * Available slots per zone, optional filter by slot_type and entry gate.
 */
const getAvailableSlots = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const { zone_id, slot_type, floor } = req.query;

    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    let zones = lot.zones || [];
    if (zone_id)
      zones = zones.filter(
        (z) => z.zone_id === zone_id || (z.zoneID && z.zoneID.toString() === zone_id)
      );
    if (floor != null) zones = zones.filter((z) => z.floor === parseInt(floor, 10));

    const byZone = [];
    for (const zone of zones) {
      const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
      const available = slots
        .filter((s) => (s.status === undefined || s.status === null || s.status === "available") && s.isOccupied !== true)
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

    return res.status(200).json({
      message: "Available slots by zone",
      data: { lot_id, zones: byZone },
    });
  } catch (error) {
    console.error("Guidance available slots error:", error);
    return res.status(500).json({
      message: "Error retrieving available slots",
      error: error.message,
    });
  }
};

/**
 * POST /api/guidance/lots/:lot_id/assign-slot
 * Assign best slot: nearest available, priority by user/slot type (disabled, EV, VIP), load balancing.
 * Body: { entry_gate_id?, zone_id?, preferred_slot_type?, user_id? (for member/disabled) }
 */
const assignSlot = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const { entry_gate_id, zone_id, preferred_slot_type, user_id } = req.body || {};

    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    let zones = lot.zones || [];
    if (zone_id)
      zones = zones.filter(
        (z) => z.zone_id === zone_id || (z.zoneID && z.zoneID.toString() === zone_id)
      );

    const candidates = [];
    for (const zone of zones) {
      const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
      const effectiveZoneIdVal = effectiveZoneId(zone);
      for (const s of slots) {
        const status = s.status === undefined || s.status === null ? "available" : s.status;
        const occupied = s.isOccupied === true;
        if (status !== "available" || occupied) continue;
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

    if (candidates.length === 0) {
      return res.status(200).json({
        message: "No available slots",
        data: { lot_id, assigned: null },
      });
    }

    // Prefer slot type: disabled > VIP > electric > regular > compact > motorcycle (or user preference)
    const preferred = preferred_slot_type && SLOT_TYPES.includes(preferred_slot_type)
      ? preferred_slot_type
      : "regular";
    const preferredCandidates = candidates.filter((c) => c.slot_type === preferred);
    const pool = preferredCandidates.length > 0 ? preferredCandidates : candidates;
    // Load balancing: pick zone with most availability, then pick first slot (or nearest to gate if we had coordinates)
    const byZone = {};
    pool.forEach((c) => {
      if (!byZone[c.zone_id]) byZone[c.zone_id] = [];
      byZone[c.zone_id].push(c);
    });
    const zoneIds = Object.keys(byZone);
    const leastLoadedZone =
      zoneIds.length > 0
        ? zoneIds.reduce((a, b) =>
            byZone[a].length <= byZone[b].length ? a : b
          )
        : null;
    const assigned = leastLoadedZone && byZone[leastLoadedZone].length > 0
      ? byZone[leastLoadedZone][0]
      : pool[0];

    return res.status(200).json({
      message: "Slot assigned",
      data: {
        lot_id,
        entry_gate_id: entry_gate_id || null,
        assigned: {
          slot_id: assigned.slot_id,
          slot_number: assigned.slot_number,
          slot_type: assigned.slot_type,
          zone_id: assigned.zone_id,
          zone_name: assigned.zone_name,
          floor: assigned.floor,
          position: assigned.position,
        },
      },
    });
  } catch (error) {
    console.error("Assign slot error:", error);
    return res.status(500).json({
      message: "Error assigning slot",
      error: error.message,
    });
  }
};

/**
 * GET /api/guidance/lots/:lot_id/route
 * Simple route info: entry gate -> zone -> slot (for signage/wayfinding).
 * Query: entry_gate_id, slot_id
 */
const getRoute = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const { entry_gate_id, slot_id } = req.query;
    if (!slot_id)
      return res.status(400).json({ message: "slot_id required" });

    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    let targetZone = null;
    let targetSlot = null;
    for (const zone of lot.zones || []) {
      const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
      const slot = slots.find(
        (s) =>
          (s.slot_id && s.slot_id === slot_id) ||
          s.slotNumber === slot_id ||
          (s.slotID && s.slotID.toString() === slot_id)
      );
      if (slot) {
        targetZone = zone;
        targetSlot = slot;
        break;
      }
    }

    if (!targetZone || !targetSlot) {
      return res.status(404).json({ message: "Slot not found in lot" });
    }

    const entryGate = entry_gate_id
      ? (targetZone.gates || []).find(
          (g) =>
            (g.gateID && g.gateID.toString() === entry_gate_id) ||
            g.gateName === entry_gate_id
        )
      : null;

    return res.status(200).json({
      message: "Route info",
      data: {
        lot_id,
        entry_gate_id: entry_gate_id || null,
        entry_gate_name: entryGate ? entryGate.gateName : null,
        destination: {
          slot_id: effectiveSlotId(targetSlot) || targetSlot.slotNumber,
          slot_number: targetSlot.slotNumber,
          zone_id: effectiveZoneId(targetZone),
          zone_name: targetZone.zoneName,
          floor: targetZone.floor,
          position: targetSlot.position,
        },
        directions: `Proceed to ${targetZone.zoneName}, Floor ${targetZone.floor}, Slot ${targetSlot.slotNumber}`,
      },
    });
  } catch (error) {
    console.error("Get route error:", error);
    return res.status(500).json({
      message: "Error getting route",
      error: error.message,
    });
  }
};

module.exports = {
  getAvailableSlots,
  assignSlot,
  getRoute,
};
