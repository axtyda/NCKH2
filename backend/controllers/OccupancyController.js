const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
const Lot = require("../models/Lot");
const {
  resolveLotZoneSlot,
  getZoneFromLot,
  getSlotFromZone,
  effectiveZoneId,
  effectiveSlotId,
} = require("../lib/lotHelpers");

/**
 * POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
 * Report occupancy from IoT sensor (or get history)
 */
const reportOccupancy = async (req, res) => {
  try {
    const { lot_id, zone_id, slot_id } = req.params;
    const {
      status,
      detection_confidence,
      sensor_id,
      detector_id,
      session_id,
    } = req.body || {};

    const { lot, zone, slot } = await resolveLotZoneSlot(lot_id, zone_id, slot_id);
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });
    if (!zone)
      return res.status(404).json({ message: "Zone not found" });
    if (!slot)
      return res.status(404).json({ message: "Slot not found" });

    const resolvedSlotId = effectiveSlotId(slot);
    const resolvedZoneId = effectiveZoneId(zone);

    const newStatus = status === "occupied" ? "occupied" : "vacant";
    const record = new SlotOccupancyHistory({
      slot_id: resolvedSlotId,
      lot_id: lot.lot_id,
      zone_id: resolvedZoneId,
      session_id: session_id || null,
      status: newStatus,
      detected_at: new Date(),
      detector_id: detector_id || sensor_id,
      sensor_id: sensor_id || detector_id,
      detection_confidence:
        typeof detection_confidence === "number" ? detection_confidence : undefined,
    });
    await record.save();

    // Update slot in lot document
    const lotDoc = await Lot.findOne({ lot_id });
    const zIndex = lotDoc.zones.findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex >= 0 && lotDoc.zones[zIndex].mapLayout && lotDoc.zones[zIndex].mapLayout.slots) {
      const slots = lotDoc.zones[zIndex].mapLayout.slots;
      const sIndex = slots.findIndex(
        (s) =>
          (s.slot_id && s.slot_id === slot_id) ||
          (s.slotNumber === slot_id) ||
          (s.slotID && s.slotID.toString() === slot_id)
      );
      if (sIndex >= 0) {
        slots[sIndex].isOccupied = newStatus === "occupied";
        slots[sIndex].status =
          newStatus === "occupied" ? "unavailable" : "available";
        lotDoc.zones[zIndex].lastUpdated = new Date();
        await lotDoc.save();
      }
    }

    // Emit for WebSocket if available
    const io = req.app.get("io");
    if (io) {
      io.emit("slot_occupancy", {
        lot_id,
        zone_id: resolvedZoneId,
        slot_id: resolvedSlotId,
        status: newStatus,
        detected_at: record.detected_at,
        detector_id: record.detector_id,
        detection_confidence: record.detection_confidence,
      });
    }

    return res.status(201).json({
      message: "Occupancy recorded",
      data: {
        slot_id: resolvedSlotId,
        zone_id: resolvedZoneId,
        lot_id: lot.lot_id,
        status: newStatus,
        detected_at: record.detected_at,
        occupancy_history_id: record._id,
      },
    });
  } catch (error) {
    console.error("Report occupancy error:", error);
    return res.status(500).json({
      message: "Error reporting occupancy",
      error: error.message,
    });
  }
};

/**
 * GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
 * Get occupancy history for a slot
 */
const getOccupancyHistory = async (req, res) => {
  try {
    const { lot_id, zone_id, slot_id } = req.params;
    const { page = 1, limit = 50, from, to } = req.query;

    const { lot, zone, slot } = await resolveLotZoneSlot(lot_id, zone_id, slot_id);
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    if (!slot) return res.status(404).json({ message: "Slot not found" });

    const resolvedSlotId = effectiveSlotId(slot);
    const resolvedZoneId = effectiveZoneId(zone);
    const query = { lot_id, zone_id: resolvedZoneId, slot_id: resolvedSlotId };
    if (from || to) {
      query.detected_at = {};
      if (from) query.detected_at.$gte = new Date(from);
      if (to) query.detected_at.$lte = new Date(to);
    }

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * Math.max(1, parseInt(limit, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const [items, total] = await Promise.all([
      SlotOccupancyHistory.find(query)
        .sort({ detected_at: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      SlotOccupancyHistory.countDocuments(query),
    ]);

    return res.status(200).json({
      message: "Occupancy history retrieved",
      data: items,
      pagination: {
        current_page: parseInt(page, 10),
        total_pages: Math.ceil(total / limitNum),
        total_items: total,
        items_per_page: limitNum,
      },
    });
  } catch (error) {
    console.error("Get occupancy history error:", error);
    return res.status(500).json({
      message: "Error retrieving occupancy history",
      error: error.message,
    });
  }
};

module.exports = {
  reportOccupancy,
  getOccupancyHistory,
};
