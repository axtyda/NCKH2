const Device = require("../models/Device");
const DeviceTelemetry = require("../models/DeviceTelemetry");

/**
 * CRUD
 */
const createDevice = async (req, res) => {
  try {
    const data = req.body || {};
    const device = new Device(data);
    if (!device.device_id) {
      device.device_id = `DID${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    }
    const saved = await device.save();
    return res.status(201).json({ message: "Device created", data: saved });
  } catch (error) {
    console.error("Create device error:", error);
    return res.status(500).json({ message: "Error creating device", error: error.message });
  }
};

const getAllDevices = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, kind, lot_id, zone_id } = req.query;
    const query = {};
    if (status) query["status.type"] = status;
    if (kind) query["target.kind"] = kind;
    if (lot_id) query["target.lot_id"] = lot_id;
    if (zone_id) query["target.zone_id"] = zone_id;

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * Math.max(1, parseInt(limit, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const [devices, total] = await Promise.all([
      Device.find(query).sort({ created_at: -1 }).skip(skip).limit(limitNum),
      Device.countDocuments(query),
    ]);
    return res.status(200).json({
      message: "Devices retrieved",
      data: devices,
      pagination: {
        current_page: parseInt(page, 10),
        total_pages: Math.ceil(total / limitNum),
        total_items: total,
        items_per_page: limitNum,
      },
    });
  } catch (error) {
    console.error("Get devices error:", error);
    return res.status(500).json({ message: "Error retrieving devices", error: error.message });
  }
};

const getDeviceById = async (req, res) => {
  try {
    const { device_id } = req.params;
    const device = await Device.findOne({ device_id });
    if (!device)
      return res.status(404).json({ message: "Device not found" });
    return res.status(200).json({ message: "Device retrieved", data: device });
  } catch (error) {
    console.error("Get device error:", error);
    return res.status(500).json({ message: "Error retrieving device", error: error.message });
  }
};

const updateDevice = async (req, res) => {
  try {
    const { device_id } = req.params;
    const updateData = req.body || {};
    const device = await Device.findOneAndUpdate(
      { device_id },
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!device)
      return res.status(404).json({ message: "Device not found" });
    return res.status(200).json({ message: "Device updated", data: device });
  } catch (error) {
    console.error("Update device error:", error);
    return res.status(500).json({ message: "Error updating device", error: error.message });
  }
};

const deleteDevice = async (req, res) => {
  try {
    const { device_id } = req.params;
    const device = await Device.findOneAndDelete({ device_id });
    if (!device)
      return res.status(404).json({ message: "Device not found" });
    return res.status(200).json({ message: "Device deleted" });
  } catch (error) {
    console.error("Delete device error:", error);
    return res.status(500).json({ message: "Error deleting device", error: error.message });
  }
};

/**
 * POST /api/devices/:device_id/control
 * Send control command: open gate, toggle light, calibrate sensor, etc.
 */
const controlDevice = async (req, res) => {
  try {
    const { device_id } = req.params;
    const { command, params = {} } = req.body || {};
    const device = await Device.findOne({ device_id });
    if (!device)
      return res.status(404).json({ message: "Device not found" });

    // Persist last control command; actual hardware control would go via MQTT
    const controlPayload = { command, params, at: new Date() };
    device.output = device.output || {};
    device.output.at = controlPayload.at;
    device.output.raw = Buffer.from(JSON.stringify(controlPayload));
    await device.save();

    const io = req.app.get("io");
    if (io) {
      io.emit("device_control", {
        device_id,
        command,
        params,
        at: controlPayload.at,
      });
    }

    return res.status(200).json({
      message: "Control command sent",
      data: { device_id, command, params },
    });
  } catch (error) {
    console.error("Control device error:", error);
    return res.status(500).json({ message: "Error sending control", error: error.message });
  }
};

/**
 * GET /api/devices/:device_id/status
 * Health check, last ping, metrics (including latest telemetry)
 */
const getDeviceStatus = async (req, res) => {
  try {
    const { device_id } = req.params;
    const device = await Device.findOne({ device_id }).lean();
    if (!device)
      return res.status(404).json({ message: "Device not found" });

    const latestTelemetry = await DeviceTelemetry.findOne(
      { device_id }
    )
      .sort({ timestamp: -1 })
      .lean();

    return res.status(200).json({
      message: "Device status",
      data: {
        device_id: device.device_id,
        name: device.name,
        status: device.status,
        target: device.target,
        latest_output: device.latest_output,
        mqtt: device.mqtt,
        telemetry: latestTelemetry || null,
      },
    });
  } catch (error) {
    console.error("Get device status error:", error);
    return res.status(500).json({ message: "Error getting device status", error: error.message });
  }
};

/**
 * POST /api/devices/:device_id/telemetry
 * Ingest telemetry (called by device or MQTT handler)
 */
const reportTelemetry = async (req, res) => {
  try {
    const { device_id } = req.params;
    const { metrics = {} } = req.body || {};
    const device = await Device.findOne({ device_id });
    if (!device)
      return res.status(404).json({ message: "Device not found" });

    const telemetry = new DeviceTelemetry({
      device_id,
      timestamp: new Date(),
      metrics: {
        uptime: metrics.uptime,
        last_event: metrics.last_event,
        error_count: metrics.error_count,
        temperature: metrics.temperature,
        last_ping: metrics.last_ping || new Date(),
        ...metrics,
      },
    });
    await telemetry.save();

    return res.status(201).json({
      message: "Telemetry recorded",
      data: { device_id, timestamp: telemetry.timestamp },
    });
  } catch (error) {
    console.error("Report telemetry error:", error);
    return res.status(500).json({ message: "Error recording telemetry", error: error.message });
  }
};

module.exports = {
  createDevice,
  getAllDevices,
  getDeviceById,
  updateDevice,
  deleteDevice,
  controlDevice,
  getDeviceStatus,
  reportTelemetry,
};
