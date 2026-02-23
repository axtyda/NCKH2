const express = require("express");
const router = express.Router();
const {
  getAvailableSlots,
  assignSlot,
  getRoute,
} = require("../controllers/GuidanceController");

router.get("/lots/:lot_id/available-slots", getAvailableSlots);
router.post("/lots/:lot_id/assign-slot", assignSlot);
router.get("/lots/:lot_id/route", getRoute);

module.exports = router;
