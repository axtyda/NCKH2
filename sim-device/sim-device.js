const mqtt = require("mqtt");

const DEVICE_ID = "DID_SIM_1";
const SLOT_ID = "SLOT-001";
const LOT_ID = "LOT-01";
const ZONE_ID = "ZONE-A";

const brokerUrl = "mqtt://localhost:1883";

const client = mqtt.connect(brokerUrl);

client.on("connect", () => {
  console.log("Sim device connected to broker");

  // Heartbeat every 5 seconds
  setInterval(() => {
    client.publish(
      `parking/devices/${DEVICE_ID}/status`,
      JSON.stringify({
        metrics: {
          uptime: Date.now(),
          temperature: 40 + Math.random() * 5,
          last_event: "idle",
          error_count: 0,
          last_ping: new Date().toISOString(),
        },
      })
    );
    console.log("Published device status");
  }, 5000);

  // Toggle occupancy every 10 seconds
  let occupied = false;
  setInterval(() => {
    occupied = !occupied;
    client.publish(
      `parking/slots/${SLOT_ID}/occupancy`,
      JSON.stringify({
        lot_id: LOT_ID,
        zone_id: ZONE_ID,
        status: occupied ? "occupied" : "vacant",
        sensor_id: DEVICE_ID,
        detection_confidence: 0.95,
      })
    );
    console.log(`Published occupancy: ${occupied ? "occupied" : "vacant"}`);
  }, 10000);
});

client.on("error", (err) => {
  console.error("MQTT error in sim device:", err.message);
});