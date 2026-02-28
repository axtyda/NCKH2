const express = require("express");
const router = express.Router();
const { requireAdmin } = require("../middleware/auth");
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

router.post("/", requireAdmin, createDevice);
router.get("/", getAllDevices);
router.get("/:device_id", getDeviceById);
router.put("/:device_id", requireAdmin, updateDevice);
router.delete("/:device_id", requireAdmin, deleteDevice);

router.post("/:device_id/control", controlDevice);
router.get("/:device_id/status", getDeviceStatus);
router.post("/:device_id/telemetry", reportTelemetry);

// Pair a physical IoT device (identified by device_id, e.g. scan) to an existing target (slot/gate/etc.).
router.post("/:device_id/pair", requireAdmin, pairDeviceToTarget);

module.exports = router;
