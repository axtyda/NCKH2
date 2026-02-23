const express = require("express");
const router = express.Router({ mergeParams: true });
const {
  reportOccupancy,
  getOccupancyHistory,
} = require("../controllers/OccupancyController");

// GET/POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
router.get("/", getOccupancyHistory);
router.post("/", reportOccupancy);

module.exports = router;
