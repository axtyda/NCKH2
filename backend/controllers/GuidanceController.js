const Lot = require("../models/Lot");
const { effectiveZoneId, effectiveSlotId } = require("../lib/lotHelpers");
const slotAssignmentService = require("../services/slotAssignmentService");
const { getAvailableSlotsFromLot } = require("../lib/slotAvailability");

/**
 * GET /api/guidance/lots/:lot_id/available-slots
 * Available slots per zone, optional filter by slot_type, zone_id, floor.
 * Uses shared slotAvailability helper; treats reserved_until < now as available.
 */
const getAvailableSlots = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const { zone_id, slot_type, floor } = req.query;

    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    const { zones } = getAvailableSlotsFromLot(lot, { zone_id, slot_type, floor }, { groupByZone: true });

    return res.status(200).json({
      message: "Available slots by zone",
      data: { lot_id, zones },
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
 * Assign best slot atomically (reserves slot before return). Priority by slot type, load balancing.
 * Body: { entry_gate_id?, zone_id?, preferred_slot_type?, user_id? (for member/disabled) }
 */
const assignSlot = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const { entry_gate_id, zone_id, preferred_slot_type, user_id } = req.body || {};

    const lotExists = await Lot.exists({ lot_id });
    if (!lotExists) return res.status(404).json({ message: "Lot not found" });

    const assigned = await slotAssignmentService.assignSlot(lot_id, {
      zone_id,
      preferred_slot_type,
      entry_gate_id,
      user_id,
    });

    if (!assigned) {
      return res.status(200).json({
        message: "No available slots",
        data: { lot_id, assigned: null },
      });
    }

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
          reserved_until: assigned.reserved_until,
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
