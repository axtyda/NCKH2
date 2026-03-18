/**
 * MQTT integration for parking lot management.
 * Topics (event-driven architecture):
 *   devices/{device_id}/status   -> Device health
 *   slots/{slot_id}/occupancy    -> Real-time slot updates
 *   gates/{gate_id}/control      -> Barrier commands
 *   lights/{zone_id}/command     -> Lighting control
 *   anpr/{camera_id}/plate       -> License plate events
 *
 * Set MQTT_BROKER_URL (e.g. mqtt://localhost:1883) and MQTT_ENABLED=true to enable.
 */

let client = null;
let io = null;

const deviceTelemetryLastStored = new Map();
const rawInterval = parseInt(process.env.DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS || "60000", 10);
const TELEMETRY_INTERVAL_MS =
  Number.isNaN(rawInterval) || rawInterval < 1000 ? 60000 : rawInterval;

function getClient() {
  return client;
}

/** Returns true if MQTT client exists and is connected (can publish). */
function isAvailable() {
  const c = getClient();
  return !!(c && c.connected);
}

function setIo(socketIo) {
  io = socketIo;
}

function connect() {
  const configService = require('./configService');
  const enabled = configService.get('mqtt_enabled');
  const brokerUrl = configService.get('mqtt_broker_url');
  if (!enabled) {
    console.log("MQTT disabled (set MQTT_ENABLED=true and MQTT_BROKER_URL to enable)");
    return null;
  }
  try {
    const mqtt = require("mqtt");
    client = mqtt.connect(brokerUrl, {
      reconnectPeriod: 5000,
      connectTimeout: 10000,
    });
    client.on("connect", () => {
      console.log("MQTT connected to", brokerUrl);
      subscribeAll();
    });
    client.on("error", (err) => console.error("MQTT error:", err));
    client.on("close", () => console.log("MQTT connection closed"));
    client.on("reconnect", () => console.log("MQTT reconnecting..."));

    client.on("message", (topic, payload) => {
      const raw = payload.toString();
      let data = raw;
      try {
        data = JSON.parse(raw);
      } catch (_) {}
      handleMessage(topic, data);
    });

    return client;
  } catch (err) {
    console.error("MQTT require/connect failed:", err.message);
    return null;
  }
}

const TOPIC_PREFIX = "parking/";

function subscribeAll() {
  if (!client || !client.connected) return;
  const topics = [
    `${TOPIC_PREFIX}devices/+/status`,
    `${TOPIC_PREFIX}slots/+/occupancy`,
    `${TOPIC_PREFIX}gates/+/control`,
    `${TOPIC_PREFIX}lights/+/command`,
    `${TOPIC_PREFIX}anpr/+/plate`,
  ];
  topics.forEach((t) => {
    client.subscribe(t, (err) => {
      if (err) console.error("MQTT subscribe error", t, err);
    });
  });
}

async function handleMessage(topic, data) {
  const parts = topic.replace(TOPIC_PREFIX, "").split("/");
  const [resource, id] = parts;

  if (io) {
    io.emit("mqtt_message", { topic, resource, id, data });
  }

  switch (resource) {
    case "devices":
      // devices/{device_id}/status -> auto-discover + update Device last_seen
      if (parts[2] === "status") {
        const Device = require("../models/Device");
        const DeviceTelemetry = require("../models/DeviceTelemetry");
        const deviceId = id;
        const now_ts = new Date();

        // Extract device info from MQTT payload for identification
        const deviceInfo = typeof data === "object" ? data : {};

        // Upsert: if device doesn't exist, auto-create it with "discovered" status
        const result = await Device.findOneAndUpdate(
          { device_id: deviceId },
          {
            $set: {
              "mqtt.last_message": typeof data === "object" ? JSON.stringify(data) : data,
              "mqtt.last_seen_at": now_ts,
            },
            $setOnInsert: {
              device_id: deviceId,
              name: deviceInfo.name || "",
              role: deviceInfo.role || "generic",
              status: { type: "inactive" },
              config: {
                discovered: true,
                firmware: deviceInfo.firmware || null,
                mac: deviceInfo.mac || null,
                ip: deviceInfo.ip || null,
                device_type: deviceInfo.device_type || null,
              },
            },
          },
          { upsert: true, new: true, rawResult: true }
        );

        const wasNewDevice = result.lastErrorObject?.upserted;

        // Emit real-time device_status event for frontend
        if (io) {
          io.emit("device_status", {
            device_id: deviceId,
            online: true,
            last_seen_at: now_ts,
          });

          // Emit device_discovered for brand-new devices
          if (wasNewDevice) {
            const newDevice = result.value?.toObject ? result.value.toObject() : result.value;
            io.emit("device_discovered", {
              device_id: deviceId,
              name: deviceInfo.name || "",
              firmware: deviceInfo.firmware || null,
              mac: deviceInfo.mac || null,
              ip: deviceInfo.ip || null,
              device_type: deviceInfo.device_type || null,
              discovered_at: now_ts,
              device: newDevice,
            });
          }
        }
        if (typeof data === "object" && data.metrics) {
          const now = Date.now();
          const last = deviceTelemetryLastStored.get(deviceId) ?? 0;
          if (now - last >= TELEMETRY_INTERVAL_MS) {
            deviceTelemetryLastStored.set(deviceId, now);
            const telemetry = new DeviceTelemetry({
              device_id: deviceId,
              timestamp: new Date(),
              metrics: data.metrics,
            });
            await telemetry.save().catch(() => {});
          }
        }
      }
      break;
    case "slots":
      // slots/{slot_id}/occupancy -> call occupancyService (same logic as REST API)
      // IoT device (e.g. detector-iot-1 paired with Slot 1) detects vehicle, sends update via MQTT
      if (parts[2] === "occupancy" && typeof data === "object" && data.lot_id && data.zone_id) {
        const occupancyService = require("./occupancyService");
        try {
          await occupancyService.reportOccupancy(
            data.lot_id,
            data.zone_id,
            id,
            {
              status: data.status,
              detection_confidence: data.detection_confidence,
              sensor_id: data.sensor_id,
              detector_id: data.detector_id,
              session_id: data.session_id,
            },
            io
          );
        } catch (err) {
          console.error("MQTT occupancy error:", err);
        }
      }
      break;
    case "gates":
    case "lights":
    case "anpr":
      // Forward to dashboard / kiosks via io already emitted above
      break;
    default:
      break;
  }
}

function publish(topicSuffix, payload) {
  if (!client || !client.connected) return false;
  const topic = `${TOPIC_PREFIX}${topicSuffix}`;
  const body = typeof payload === "object" ? JSON.stringify(payload) : payload;
  client.publish(topic, body, (err) => {
    if (err) console.error("MQTT publish error", topic, err);
  });
  return true;
}

function disconnect() {
  if (client) {
    client.end();
    client = null;
  }
}

/** For tests: clear in-memory telemetry sampling state (per-device last stored time). */
function clearTelemetrySamplingState() {
  deviceTelemetryLastStored.clear();
}

module.exports = {
  connect,
  disconnect,
  getClient,
  isAvailable,
  setIo,
  publish,
  TOPIC_PREFIX,
  handleMessage,
  clearTelemetrySamplingState,
};
