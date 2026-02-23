const Kiosk = require("../models/Kiosk");
const User = require("../models/User");
const GuestCard = require("../models/GuestCard");
const Lot = require("../models/Lot");
const Session = require("../models/Session");
const { getZoneFromLot, getSlotFromZone, effectiveSlotId } = require("../lib/lotHelpers");

/**
 * CRUD
 */
const createKiosk = async (req, res) => {
  try {
    const body = req.body || {};
    const kiosk = new Kiosk({
      device_id: body.device_id,
      lot_id: body.lot_id,
      zone_id: body.zone_id,
      kiosk_type: body.kiosk_type || "combined",
      state: body.state || {},
    });
    const saved = await kiosk.save();
    return res.status(201).json({ message: "Kiosk registered", data: saved });
  } catch (error) {
    console.error("Create kiosk error:", error);
    return res.status(500).json({ message: "Error registering kiosk", error: error.message });
  }
};

const getAllKiosks = async (req, res) => {
  try {
    const { lot_id, kiosk_type } = req.query;
    const query = {};
    if (lot_id) query.lot_id = lot_id;
    if (kiosk_type) query.kiosk_type = kiosk_type;
    const kiosks = await Kiosk.find(query).sort({ created_at: -1 });
    return res.status(200).json({ message: "Kiosks retrieved", data: kiosks });
  } catch (error) {
    console.error("Get kiosks error:", error);
    return res.status(500).json({ message: "Error retrieving kiosks", error: error.message });
  }
};

const getKioskById = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const kiosk = await Kiosk.findOne({ kiosk_id });
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });
    return res.status(200).json({ message: "Kiosk retrieved", data: kiosk });
  } catch (error) {
    console.error("Get kiosk error:", error);
    return res.status(500).json({ message: "Error retrieving kiosk", error: error.message });
  }
};

const updateKiosk = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const updateData = req.body || {};
    const kiosk = await Kiosk.findOneAndUpdate(
      { kiosk_id },
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });
    return res.status(200).json({ message: "Kiosk updated", data: kiosk });
  } catch (error) {
    console.error("Update kiosk error:", error);
    return res.status(500).json({ message: "Error updating kiosk", error: error.message });
  }
};

const deleteKiosk = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const kiosk = await Kiosk.findOneAndDelete({ kiosk_id });
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });
    return res.status(200).json({ message: "Kiosk deleted" });
  } catch (error) {
    console.error("Delete kiosk error:", error);
    return res.status(500).json({ message: "Error deleting kiosk", error: error.message });
  }
};

/**
 * POST /api/kiosks/:kiosk_id/scan-rfid
 * Pre-validate RFID before session creation: check capacity, card validity, member status.
 */
const scanRfid = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const { RFID } = req.body || {};
    if (!RFID) return res.status(400).json({ message: "Missing RFID" });

    const kiosk = await Kiosk.findOne({ kiosk_id });
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });

    const lot = await Lot.findOne({ lot_id: kiosk.lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    const ongoingCount = await Session.countDocuments({
      lot_id: kiosk.lot_id,
      status: "ongoing",
    });
    const capacity = typeof lot.capacity === "number" ? lot.capacity : 0;
    const lotFull = ongoingCount >= capacity;

    let user = null;
    let cardType = "unknown";
    const gc = await GuestCard.findOne({ card_id: RFID, status: "active" });
    if (gc) {
      cardType = "guest";
    } else {
      user = await User.findOne({ rfid_cards: RFID }).lean();
      if (user) {
        const now = new Date();
        const mp = user.membership_plan || {};
        const active =
          mp.status === "yes" &&
          (!mp.start_date || mp.start_date <= now) &&
          (!mp.end_date || now <= mp.end_date);
        cardType = active ? "member" : "member_inactive";
      }
    }

    return res.status(200).json({
      message: "RFID scan result",
      data: {
        RFID,
        lot_id: kiosk.lot_id,
        lot_full: lotFull,
        capacity,
        ongoing_count: ongoingCount,
        card_type: cardType,
        user_id: user ? user.user_id : null,
        can_proceed: !lotFull && (cardType === "guest" || cardType === "member"),
      },
    });
  } catch (error) {
    console.error("Scan RFID error:", error);
    return res.status(500).json({ message: "Error scanning RFID", error: error.message });
  }
};

/**
 * GET /api/kiosks/:kiosk_id/available-slots
 * Available slots for the kiosk's lot/zone for wayfinding.
 */
const getAvailableSlots = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const { zone_id, slot_type } = req.query;

    const kiosk = await Kiosk.findOne({ kiosk_id });
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });

    const lot = await Lot.findOne({ lot_id: kiosk.lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });

    const zones = (lot.zones || []).filter(
      (z) => !zone_id || z.zone_id === zone_id || (z.zoneID && z.zoneID.toString() === zone_id)
    );
    const slots = [];
    for (const zone of zones) {
      const zoneSlots = (zone.mapLayout && zone.mapLayout.slots) || [];
      const effectiveZoneId = zone.zone_id || (zone.zoneID && zone.zoneID.toString());
      for (const s of zoneSlots) {
        if (s.status !== "available" || s.isOccupied) continue;
        if (slot_type && s.slot_type !== slot_type) continue;
        slots.push({
          slot_id: effectiveSlotId(s) || s.slotNumber,
          slot_number: s.slotNumber,
          slot_type: s.slot_type || "regular",
          zone_id: effectiveZoneId,
          zone_name: zone.zoneName,
          floor: zone.floor,
          position: s.position,
        });
      }
    }

    return res.status(200).json({
      message: "Available slots",
      data: { lot_id: kiosk.lot_id, slots },
    });
  } catch (error) {
    console.error("Get available slots error:", error);
    return res.status(500).json({ message: "Error retrieving slots", error: error.message });
  }
};

/**
 * POST /api/kiosks/:kiosk_id/manual-override
 * Operator assist: e.g. force open gate, mark session as paid, assign slot.
 */
const manualOverride = async (req, res) => {
  try {
    const { kiosk_id } = req.params;
    const { action, payload = {} } = req.body || {};
    if (!action)
      return res.status(400).json({ message: "Missing action" });

    const kiosk = await Kiosk.findOne({ kiosk_id });
    if (!kiosk) return res.status(404).json({ message: "Kiosk not found" });

    kiosk.state = kiosk.state || {};
    kiosk.state.last_action = action;
    kiosk.state.last_action_at = new Date();
    if (payload.operator_admin_id) kiosk.state.operator_admin_id = payload.operator_admin_id;
    await kiosk.save();

    const io = req.app.get("io");
    if (io) {
      io.emit("kiosk_override", {
        kiosk_id,
        action,
        payload,
        at: kiosk.state.last_action_at,
      });
    }

    return res.status(200).json({
      message: "Manual override recorded",
      data: { kiosk_id, action, payload },
    });
  } catch (error) {
    console.error("Manual override error:", error);
    return res.status(500).json({ message: "Error applying override", error: error.message });
  }
};

module.exports = {
  createKiosk,
  getAllKiosks,
  getKioskById,
  updateKiosk,
  deleteKiosk,
  scanRfid,
  getAvailableSlots,
  manualOverride,
};
