const express = require("express");
const router = express.Router();
const {
  createKiosk,
  getAllKiosks,
  getKioskById,
  updateKiosk,
  deleteKiosk,
  scanRfid,
  getAvailableSlots,
  manualOverride,
} = require("../controllers/KioskController");

router.post("/", createKiosk);
router.get("/", getAllKiosks);
router.get("/:kiosk_id", getKioskById);
router.put("/:kiosk_id", updateKiosk);
router.delete("/:kiosk_id", deleteKiosk);

router.post("/:kiosk_id/scan-rfid", scanRfid);
router.get("/:kiosk_id/available-slots", getAvailableSlots);
router.post("/:kiosk_id/manual-override", manualOverride);

module.exports = router;
