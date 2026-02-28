const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
const {
  resolveLotZoneSlot,
  effectiveZoneId,
  effectiveSlotId,
} = require("../lib/lotHelpers");
const occupancyService = require("../services/occupancyService");

/**
 * POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
 * Report occupancy from IoT sensor or REST client.
 * Delegates to occupancyService (shared with MQTT). Updates slot isOccupied/status on Lot.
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

    const io = req.app.get("io");
    const result = await occupancyService.reportOccupancy(
      lot_id,
      zone_id,
      slot_id,
      { status, detection_confidence, sensor_id, detector_id, session_id },
      io
    );

    return res.status(201).json({
      message: "Occupancy recorded",
      data: {
        slot_id: result.slot_id,
        zone_id: result.zone_id,
        lot_id: result.lot_id,
        status: result.status,
        detected_at: result.detected_at,
        occupancy_history_id: result.record._id,
      },
    });
  } catch (error) {
    if (error.message === "Lot not found" || error.message === "Zone not found" || error.message === "Slot not found") {
      return res.status(404).json({ message: error.message });
    }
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
