const express = require("express");
const router = express.Router({ mergeParams: true });
const {
  reportOccupancy,
  getOccupancyHistory,
} = require("../controllers/OccupancyController");
const { requireRole } = require("../middleware/auth");

// GET/POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
router.get("/", getOccupancyHistory);
// POST restricted to kiosk/admin (IoT proxies, kiosks); prevents fake occupancy from regular users
router.post("/", requireRole(["admin", "kiosk"]), reportOccupancy);

module.exports = router;
