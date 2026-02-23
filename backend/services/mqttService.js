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

function getClient() {
  return client;
}

function setIo(socketIo) {
  io = socketIo;
}

function connect() {
  const enabled = process.env.MQTT_ENABLED === "true";
  const brokerUrl = process.env.MQTT_BROKER_URL || "mqtt://localhost:1883";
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
      // devices/{device_id}/status -> update Device last_seen, optionally DeviceTelemetry
      if (parts[2] === "status") {
        const Device = require("../models/Device");
        const DeviceTelemetry = require("../models/DeviceTelemetry");
        const deviceId = id;
        await Device.findOneAndUpdate(
          { device_id: deviceId },
          {
            $set: {
              "mqtt.last_message": typeof data === "object" ? JSON.stringify(data) : data,
              "mqtt.last_seen_at": new Date(),
            },
          }
        );
        if (typeof data === "object" && data.metrics) {
          const telemetry = new DeviceTelemetry({
            device_id: deviceId,
            timestamp: new Date(),
            metrics: data.metrics,
          });
          await telemetry.save().catch(() => {});
        }
      }
      break;
    case "slots":
      // slots/{slot_id}/occupancy -> forward to occupancy API logic (or persist SlotOccupancyHistory)
      if (parts[2] === "occupancy" && typeof data === "object" && data.lot_id && data.zone_id) {
        const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
        const Lot = require("../models/Lot");
        const record = new SlotOccupancyHistory({
          slot_id: id,
          lot_id: data.lot_id,
          zone_id: data.zone_id,
          session_id: data.session_id || null,
          status: data.status === "occupied" ? "occupied" : "vacant",
          detected_at: new Date(),
          detector_id: data.detector_id || data.sensor_id,
          sensor_id: data.sensor_id || data.detector_id,
          detection_confidence: data.detection_confidence,
        });
        await record.save().catch(() => {});
        if (io) {
          io.emit("slot_occupancy", {
            slot_id: id,
            lot_id: data.lot_id,
            zone_id: data.zone_id,
            status: record.status,
            detected_at: record.detected_at,
          });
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

module.exports = {
  connect,
  disconnect,
  getClient,
  setIo,
  publish,
  TOPIC_PREFIX,
};
