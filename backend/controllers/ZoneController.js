const Lot = require("../models/Lot");
const { getZoneFromLot, getSlotFromZone, effectiveZoneId, effectiveSlotId } = require("../lib/lotHelpers");

const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];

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
    const lot = await Lot.findOne({ lot_id });
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });

    const zoneId =
      body.zone_id ||
      `ZONE-${(lot.zones || []).length + 1}-${Date.now().toString(36)}`;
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
    const newZone = {
      zone_id: zoneId,
      zoneName: body.zoneName || `Zone ${(lot.zones || []).length + 1}`,
      floor: body.floor ?? 1,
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
    if (!lot.zones) lot.zones = [];
    lot.zones.push(newZone);
    await lot.save();

    return res.status(201).json({
      message: "Zone created",
      data: newZone,
    });
  } catch (error) {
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

    const allowed = ["zoneName", "floor", "totalSpace", "mapLayout", "gates"];
    allowed.forEach((key) => {
      if (updateData[key] !== undefined) lot.zones[zIndex][key] = updateData[key];
    });
    lot.zones[zIndex].lastUpdated = new Date();
    await lot.save();

    return res.status(200).json({
      message: "Zone updated",
      data: { ...lot.zones[zIndex].toObject(), zone_id: effectiveZoneId(lot.zones[zIndex]) },
    });
  } catch (error) {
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
    await lot.save();
    return res.status(200).json({ message: "Zone deleted" });
  } catch (error) {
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
 * PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id
 * Update slot status or slot_type
 */
const updateSlot = async (req, res) => {
  try {
    const { lot_id, zone_id, slot_id } = req.params;
    const { status, slot_type, isOccupied } = req.body || {};
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });
    const slots = lot.zones[zIndex].mapLayout && lot.zones[zIndex].mapLayout.slots;
    if (!slots) return res.status(404).json({ message: "No slots in zone" });
    const sIndex = slots.findIndex(
      (s) =>
        (s.slot_id && s.slot_id === slot_id) ||
        s.slotNumber === slot_id ||
        (s.slotID && s.slotID.toString() === slot_id)
    );
    if (sIndex < 0) return res.status(404).json({ message: "Slot not found" });

    if (status && ["available", "unavailable", "reserved"].includes(status))
      slots[sIndex].status = status;
    if (slot_type && SLOT_TYPES.includes(slot_type)) slots[sIndex].slot_type = slot_type;
    if (typeof isOccupied === "boolean") slots[sIndex].isOccupied = isOccupied;
    if (!slots[sIndex].slot_id) slots[sIndex].slot_id = effectiveSlotId(slots[sIndex]) || slot_id;
    lot.zones[zIndex].lastUpdated = new Date();
    await lot.save();

    return res.status(200).json({
      message: "Slot updated",
      data: { ...slots[sIndex].toObject(), slot_id: effectiveSlotId(slots[sIndex]) },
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
  updateSlot,
};
