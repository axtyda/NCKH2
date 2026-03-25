const express = require("express");
const router = express.Router({ mergeParams: true });
const { requireAdmin } = require("../middleware/auth");
const {
  getZones,
  createZone,
  getZoneById,
  updateZone,
  updateZoneLayout,
  deleteZone,
  getSlots,
  createSlotStandalone,
  updateSlot,
} = require("../controllers/ZoneController");
// Auth temporarily removed — will be re-added when auth feature is implemented
const occupancyRoutes = require("./occupancyRoutes");

// Zones under lot
router.get("/", getZones);
router.post("/", requireAdmin, createZone);

// Slots and occupancy (more specific than :zone_id)
router.get("/:zone_id/slots", getSlots);
router.post("/:zone_id/slots", requireAdmin, createSlotStandalone);
router.patch("/:zone_id/slots/:slot_id", requireAdmin, updateSlot);
router.use("/:zone_id/slots/:slot_id/occupancy", occupancyRoutes);

router.get("/:zone_id", getZoneById);
router.put("/:zone_id", requireAdmin, updateZone);
router.patch("/:zone_id/layout", requireAdmin, updateZoneLayout);
router.delete("/:zone_id", requireAdmin, deleteZone);

module.exports = router;
