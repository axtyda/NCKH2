const express = require("express");
const router = express.Router();
// Auth temporarily removed
const {
  createDevice,
  getAllDevices,
  getDeviceById,
  updateDevice,
  deleteDevice,
  controlDevice,
  getDeviceStatus,
  reportTelemetry,
  pairDeviceToTarget,
} = require("../controllers/DeviceController");

router.post("/", createDevice);
router.get("/", getAllDevices);
router.get("/:device_id", getDeviceById);
router.put("/:device_id", updateDevice);
router.delete("/:device_id", deleteDevice);

router.post("/:device_id/control", controlDevice);
router.get("/:device_id/status", getDeviceStatus);
router.post("/:device_id/telemetry", reportTelemetry);

router.post("/:device_id/pair", pairDeviceToTarget);

module.exports = router;
