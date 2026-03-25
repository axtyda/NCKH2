const Device = require("../models/Device");
const DeviceTelemetry = require("../models/DeviceTelemetry");
const { resolveLotZoneSlot } = require("../lib/lotHelpers");
const auditLog = require("../lib/auditLog");
const mqttService = require("../services/mqttService");

async function validateSlotTarget(target) {
  if (!target || target.kind !== "slot") return null;
  const { lot_id, zone_id, slot_id } = target;
  if (!lot_id || !zone_id || !slot_id) {
    return {
      status: 400,
      body: {
        message: "Invalid target for slot device",
        error: "lot_id, zone_id and slot_id are required for target.kind = 'slot'",
      },
    };
  }
  const { lot, zone, slot } = await resolveLotZoneSlot(lot_id, zone_id, slot_id);
  if (!lot || !zone || !slot) {
    return {
      status: 400,
      body: {
        message: "Target slot does not exist",
        error: "Provided lot_id, zone_id or slot_id does not resolve to an existing slot",
      },
    };
  }
  return null;
}

function normalizeGridPosition(gridPosition) {
  if (gridPosition === undefined) return { ok: true, value: undefined };
  if (gridPosition === null) return { ok: true, value: null };
  const row = Number(gridPosition?.row);
  const column = Number(gridPosition?.column);
  if (!Number.isInteger(row) || !Number.isInteger(column) || row < 1 || column < 1) {
    return { ok: false, reason: "grid_position must be null or { row, column } with integers >= 1" };
  }
  return { ok: true, value: { row, column } };
}

function resolveControlRouting(device, command, params) {
  if (device?.target?.kind === "gate" && device.target.gate_id) {
    const mqttCommand =
      command === "open" ? "open_gate" :
      command === "close" ? "close_gate" :
      command;
    return {
      topic: `gates/${device.target.gate_id}/control`,
      payload: { command: mqttCommand, params },
    };
  }

  if (device?.role === "light" && device?.target?.zone_id) {
    return {
      topic: `lights/${device.target.zone_id}/command`,
      payload: { command, params },
    };
  }

  if (device?.role === "ventilation" && device?.target?.zone_id) {
    return {
      topic: `ventilation/${device.target.zone_id}/command`,
      payload: { command, params },
    };
  }

  return null;
}

/**
 * CRUD
 */
const createDevice = async (req, res) => {
  try {
    const data = req.body || {};

    // Optional safety: if a target is provided, ensure the referenced lot/zone/slot exists.
    const targetValidation = await validateSlotTarget(data.target);
    if (targetValidation) {
      return res.status(targetValidation.status).json(targetValidation.body);
    }
    const gridPositionCheck = normalizeGridPosition(data.grid_position);
    if (!gridPositionCheck.ok) {
      return res.status(400).json({ message: gridPositionCheck.reason });
    }
    if (gridPositionCheck.value !== undefined) {
      data.grid_position = gridPositionCheck.value;
    }

    const device = new Device(data);
    if (!device.device_id) {
      device.device_id = `DID${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    }

    try {
      const saved = await device.save();
      const savedPlain = saved && typeof saved.toObject === "function" ? saved.toObject() : { ...saved };
      await auditLog.record(req, "create", "device", null, savedPlain);
      return res.status(201).json({ message: "Device created", data: saved });
    } catch (err) {
      // Handle duplicate device_id atomically via unique index
      if (err && err.code === 11000) {
        return res.status(409).json({
          message: "Device already exists",
          error: "device_id must be unique",
        });
      }
      throw err;
    }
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
    const targetValidation = await validateSlotTarget(updateData.target);
    if (targetValidation) {
      return res.status(targetValidation.status).json(targetValidation.body);
    }
    const gridPositionCheck = normalizeGridPosition(updateData.grid_position);
    if (!gridPositionCheck.ok) {
      return res.status(400).json({ message: gridPositionCheck.reason });
    }
    if (gridPositionCheck.value !== undefined) {
      updateData.grid_position = gridPositionCheck.value;
    }
    const existing = await Device.findOne({ device_id });
    if (!existing)
      return res.status(404).json({ message: "Device not found" });
    const oldPlain = existing && typeof existing.toObject === "function" ? existing.toObject() : { ...existing };

    const device = await Device.findOneAndUpdate(
      { device_id },
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!device)
      return res.status(404).json({ message: "Device not found" });
    const newPlain = device && typeof device.toObject === "function" ? device.toObject() : { ...device };
    await auditLog.record(req, "update", "device", oldPlain, newPlain);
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
    const deletedPlain = device && typeof device.toObject === "function" ? device.toObject() : { ...device };
    await auditLog.record(req, "delete", "device", deletedPlain, null);
    return res.status(200).json({ message: "Device deleted" });
  } catch (error) {
    console.error("Delete device error:", error);
    return res.status(500).json({ message: "Error deleting device", error: error.message });
  }
};

/**
 * POST /api/devices/:device_id/pair
 * Pair a physical IoT device to an existing target (e.g. slot) in the system.
 *
 * Example body for slot pairing:
 * {
 *   "kind": "slot",
 *   "lot_id": "LOT-01",
 *   "zone_id": "ZONE-A",
 *   "slot_id": "SLOT-001"
 * }
 */
const pairDeviceToTarget = async (req, res) => {
  try {
    const { device_id } = req.params;
    const body = req.body || {};
    const { kind, lot_id, zone_id, slot_id } = body;
    const targetValidation = await validateSlotTarget(
      kind
        ? {
            kind,
            lot_id,
            zone_id,
            slot_id,
            gate_id: body.gate_id,
          }
        : null
    );
    if (targetValidation) {
      return res.status(targetValidation.status).json(targetValidation.body);
    }
    const gridPositionCheck = normalizeGridPosition(body.grid_position);
    if (!gridPositionCheck.ok) {
      return res.status(400).json({ message: gridPositionCheck.reason });
    }

    if (!kind) {
      return res.status(400).json({
        message: "Invalid pair request",
        error: "Field 'kind' is required (e.g. 'slot')",
      });
    }

    // Upsert device: if it exists, update the target; otherwise create a new one.
    const existing = await Device.findOne({ device_id });
    const oldPlain = existing && typeof existing.toObject === "function" ? existing.toObject() : (existing ? { ...existing } : null);

    const update = {
      target: {
        kind,
        lot_id: lot_id || null,
        zone_id: zone_id || null,
        slot_id: slot_id || null,
        gate_id: body.gate_id || null,
      },
    };
    if (body.name !== undefined) update.name = body.name;
    if (body.status !== undefined) update.status = body.status;
    if (body.role !== undefined) update.role = body.role;
    if (body.mqtt !== undefined) update.mqtt = body.mqtt;
    if (body.config !== undefined) update.config = body.config;
    if (gridPositionCheck.value !== undefined) update.grid_position = gridPositionCheck.value;

    const device = await Device.findOneAndUpdate(
      { device_id },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    );

    const newPlain = device && typeof device.toObject === "function" ? device.toObject() : { ...device };
    const auditType = oldPlain ? "update" : "create";
    await auditLog.record(req, auditType, "device", oldPlain, newPlain);

    return res.status(200).json({
      message: "Device paired to target",
      data: device,
    });
  } catch (error) {
    console.error("Pair device error:", error);
    return res.status(500).json({
      message: "Error pairing device",
      error: error.message,
    });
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

    if (!command || typeof command !== "string") {
      return res.status(400).json({ message: "command is required" });
    }

    const routing = resolveControlRouting(device, command, params);
    if (!routing) {
      return res.status(400).json({ message: "Device target is not controllable" });
    }
    if (!mqttService.isAvailable()) {
      return res.status(503).json({ message: "Device control unavailable", error: "MQTT is not connected" });
    }
    const published = mqttService.publish(routing.topic, routing.payload);
    if (!published) {
      return res.status(503).json({ message: "Device control unavailable", error: "Failed to publish MQTT command" });
    }

    const controlPayload = { command, params, at: new Date() };
    device.output = device.output || {};
    device.output.command = command;
    device.output.params = params;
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
  pairDeviceToTarget,
};
