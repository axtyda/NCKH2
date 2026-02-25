const Lot = require("../models/Lot");
const { getZoneFromLot, getSlotFromZone, effectiveZoneId, effectiveSlotId, resolveZoneFloor, normalizeSlotPosition, canAddSlotToZone } = require("../lib/lotHelpers");
const { saveLotWithRetry, ConcurrentModificationError, slotArrayFilters } = require("../lib/lotConcurrency");

const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];

const ALLOWED_FLOOR_INTENTS = ["auto-next-upper", "auto-next-lower"];

/** Build a new zone object from request body and current lot (for createZone). */
function buildNewZone(lot, body) {
  const layout = body.mapLayout || {
    row: body.dimensions?.rows ?? 0,
    column: body.dimensions?.cols ?? 0,
    layoutData: [],
    slots: [],
  };
  const slots = Array.isArray(layout.slots)
    ? layout.slots.map((s) => ({
        ...s,
        status: s.status || "available",
        isOccupied: s.isOccupied === true,
        slot_type: s.slot_type || "regular",
        position: s.position || { row: 0, column: 0 },
      }))
    : [];
  const zones = lot.zones || [];
  const zoneId =
    body.zone_id || `ZONE-${zones.length + 1}-${Date.now().toString(36)}`;
  return {
    zone_id: zoneId,
    zoneName: body.zoneName || `Zone ${zones.length + 1}`,
    floor: resolveZoneFloor(lot, body),
    totalSpace: body.totalSpace ?? (slots.length || 0),
    mapLayout: {
      row: layout.row ?? 0,
      column: layout.column ?? 0,
      layoutData: layout.layoutData || [],
      slots,
    },
    gates: body.gates || [],
    lastUpdated: new Date(),
  };
}

/**
 * GET /api/lots/:lot_id/zones
 */
const getZones = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });
    const zones = (lot.zones || []).map((z) => ({
      ...z,
      zone_id: effectiveZoneId(z) || z.zone_id,
    }));
    return res.status(200).json({ message: "Zones retrieved", data: zones });
  } catch (error) {
    console.error("Get zones error:", error);
    return res.status(500).json({ message: "Error retrieving zones", error: error.message });
  }
};

/**
 * POST /api/lots/:lot_id/zones
 */
const createZone = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const body = req.body || {};

    // Validate and normalize floor if provided.
    if (body.floor !== undefined) {
      const parsedFloor = Number(body.floor);
      if (!Number.isFinite(parsedFloor) || !Number.isInteger(parsedFloor)) {
        return res
          .status(400)
          .json({ message: "Invalid floor: must be an integer number" });
      }
      body.floor = parsedFloor;
    }

    // Validate floorIntent if provided.
    if (body.floorIntent !== undefined) {
      if (typeof body.floorIntent !== "string" || !ALLOWED_FLOOR_INTENTS.includes(body.floorIntent)) {
        return res
          .status(400)
          .json({ message: `Invalid floorIntent: must be one of ${ALLOWED_FLOOR_INTENTS.join(", ")}` });
      }
    }
    const lot = await Lot.findOne({ lot_id });
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });

    const newZone = buildNewZone(lot, body);
    if (!lot.zones) lot.zones = [];
    lot.zones.push(newZone);

    await saveLotWithRetry(lot, (fresh) => {
      const reapplyZone = buildNewZone(fresh, body);
      if (!fresh.zones) fresh.zones = [];
      fresh.zones.push(reapplyZone);
    });

    return res.status(201).json({
      message: "Zone created",
      data: newZone,
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Create zone error:", error);
    return res.status(500).json({ message: "Error creating zone", error: error.message });
  }
};

/**
 * GET /api/lots/:lot_id/zones/:zone_id
 */
const getZoneById = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    return res.status(200).json({
      message: "Zone retrieved",
      data: { ...zone, zone_id: effectiveZoneId(zone) },
    });
  } catch (error) {
    console.error("Get zone error:", error);
    return res.status(500).json({ message: "Error retrieving zone", error: error.message });
  }
};

/**
 * PUT /api/lots/:lot_id/zones/:zone_id
 */
const updateZone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const updateData = req.body || {};
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });

    const allowed = ["zoneName", "floor", "totalSpace", "gates"];
    allowed.forEach((key) => {
      if (updateData[key] !== undefined) lot.zones[zIndex][key] = updateData[key];
    });
    lot.zones[zIndex].lastUpdated = new Date();

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex < 0) return;
      allowed.forEach((key) => {
        if (updateData[key] !== undefined) fresh.zones[fzIndex][key] = updateData[key];
      });
      fresh.zones[fzIndex].lastUpdated = new Date();
    });

    return res.status(200).json({
      message: "Zone updated",
      data: { ...lot.zones[zIndex].toObject(), zone_id: effectiveZoneId(lot.zones[zIndex]) },
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Update zone error:", error);
    return res.status(500).json({ message: "Error updating zone", error: error.message });
  }
};

/**
 * DELETE /api/lots/:lot_id/zones/:zone_id
 */
const deleteZone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });
    lot.zones.splice(zIndex, 1);

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex >= 0) fresh.zones.splice(fzIndex, 1);
    });

    return res.status(200).json({ message: "Zone deleted" });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Delete zone error:", error);
    return res.status(500).json({ message: "Error deleting zone", error: error.message });
  }
};

/**
 * GET /api/lots/:lot_id/zones/:zone_id/slots
 */
const getSlots = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
    const data = slots.map((s) => ({
      ...s,
      slot_id: effectiveSlotId(s),
      slot_type: s.slot_type || "regular",
    }));
    return res.status(200).json({ message: "Slots retrieved", data });
  } catch (error) {
    console.error("Get slots error:", error);
    return res.status(500).json({ message: "Error retrieving slots", error: error.message });
  }
};

/**
 * POST /api/lots/:lot_id/zones/:zone_id/slots
 * Create a single slot in the zone (admin only). Position via body.position as { x, y } or { row, column }.
 */
const createSlotStandalone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const body = req.body || {};

    const slotNumber = typeof body.slotNumber === "string" ? body.slotNumber.trim() : "";
    if (!slotNumber) {
      return res.status(400).json({ message: "slotNumber is required" });
    }
    const SLOT_NUMBER_MAX_LENGTH = 64;
    if (slotNumber.length > SLOT_NUMBER_MAX_LENGTH) {
      return res.status(400).json({ message: `slotNumber must be at most ${SLOT_NUMBER_MAX_LENGTH} characters` });
    }

    const position = normalizeSlotPosition(body);
    if (!position) {
      return res.status(400).json({ message: "position is required and must be { x, y } or { row, column } (integers)" });
    }

    if (body.slot_type !== undefined && !SLOT_TYPES.includes(body.slot_type)) {
      return res.status(400).json({ message: `slot_type must be one of: ${SLOT_TYPES.join(", ")}` });
    }
    if (body.status !== undefined && !["available", "unavailable", "reserved"].includes(body.status)) {
      return res.status(400).json({ message: "status must be one of: available, unavailable, reserved" });
    }

    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (lot.status === "archived") {
      return res.status(404).json({ message: "Zone not found or lot is archived" });
    }

    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });

    const check = canAddSlotToZone(lot, zone, position);
    if (!check.ok) {
      return res.status(400).json({ message: check.reason });
    }

    const slots = zone.mapLayout && Array.isArray(zone.mapLayout.slots) ? zone.mapLayout.slots : [];
    const zoneIdStable = effectiveZoneId(zone) || zone_id;
    const newSlot = {
      slotNumber,
      slot_type: body.slot_type || "regular",
      status: body.status || "available",
      isOccupied: false,
      position,
      slot_id: `SLOT-${zoneIdStable}-${slots.length}-${Date.now().toString(36)}`,
    };

    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });
    if (!lot.zones[zIndex].mapLayout) lot.zones[zIndex].mapLayout = { row: 0, column: 0, layoutData: [], slots: [] };
    if (!Array.isArray(lot.zones[zIndex].mapLayout.slots)) lot.zones[zIndex].mapLayout.slots = [];
    lot.zones[zIndex].mapLayout.slots.push(newSlot);
    lot.zones[zIndex].lastUpdated = new Date();

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex < 0) return;
      if (!fresh.zones[fzIndex].mapLayout) fresh.zones[fzIndex].mapLayout = { row: 0, column: 0, layoutData: [], slots: [] };
      if (!Array.isArray(fresh.zones[fzIndex].mapLayout.slots)) fresh.zones[fzIndex].mapLayout.slots = [];
      fresh.zones[fzIndex].mapLayout.slots.push(newSlot);
      fresh.zones[fzIndex].lastUpdated = new Date();
    });

    return res.status(201).json({
      message: "Slot created",
      data: { ...newSlot, slot_id: effectiveSlotId(newSlot) || newSlot.slot_id, zone_id: zoneIdStable },
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError) {
      return res.status(409).json({ message: error.message });
    }
    console.error("Create slot error:", error);
    return res.status(500).json({ message: "Error creating slot", error: error.message });
  }
};

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id
 * Update slot status or slot_type (atomic update to avoid TOCTOU).
 */
const updateSlot = async (req, res) => {
  try {
    const { lot_id, zone_id, slot_id } = req.params;
    const { status, slot_type, isOccupied } = req.body || {};
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    const slot = getSlotFromZone(zone, slot_id);
    if (!slot) return res.status(404).json({ message: "Slot not found" });

    const $set = { "zones.$[z].lastUpdated": new Date() };
    if (status && ["available", "unavailable", "reserved"].includes(status))
      $set["zones.$[z].mapLayout.slots.$[s].status"] = status;
    if (slot_type && SLOT_TYPES.includes(slot_type))
      $set["zones.$[z].mapLayout.slots.$[s].slot_type"] = slot_type;
    if (typeof isOccupied === "boolean")
      $set["zones.$[z].mapLayout.slots.$[s].isOccupied"] = isOccupied;
    const effectiveId = effectiveSlotId(slot) || slot_id;
    $set["zones.$[z].mapLayout.slots.$[s].slot_id"] = effectiveId;

    const result = await Lot.updateOne(
      { lot_id },
      { $set },
      { arrayFilters: slotArrayFilters(zone_id, slot_id) }
    );
    if (result.matchedCount === 0) return res.status(404).json({ message: "Lot not found" });
    if (result.modifiedCount === 0) {
      return res.status(200).json({
        message: "Slot updated",
        data: { ...slot, slot_id: effectiveId, status: status ?? slot.status, slot_type: slot_type ?? slot.slot_type, isOccupied: typeof isOccupied === "boolean" ? isOccupied : slot.isOccupied },
      });
    }

    const updated = await Lot.findOne({ lot_id }).lean();
    const updatedZone = getZoneFromLot(updated, zone_id);
    const updatedSlot = updatedZone && getSlotFromZone(updatedZone, slot_id);
    return res.status(200).json({
      message: "Slot updated",
      data: { ...(updatedSlot || slot), slot_id: effectiveSlotId(updatedSlot) || effectiveId },
    });
  } catch (error) {
    console.error("Update slot error:", error);
    return res.status(500).json({ message: "Error updating slot", error: error.message });
  }
};

module.exports = {
  getZones,
  createZone,
  getZoneById,
  updateZone,
  deleteZone,
  getSlots,
  createSlotStandalone,
  updateSlot,
};
