const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const deviceRoutes = require("../routes/deviceRoutes");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");
const Device = require("../models/Device");
const mqttService = require("../services/mqttService");

let app;

function adminMiddleware(req, res, next) {
  req.user = { id: "device-test-admin", role: "admin", super_admin: true };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", adminMiddleware, zoneRoutes);
  app.use("/api/devices", adminMiddleware, deviceRoutes);
});

beforeEach(async () => {
  jest.restoreAllMocks();
  await Device.deleteMany({});
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Device Test Lot",
    address: "Device Address",
    capacity: 20,
    ...extra,
  });
  if (!lot.lot_id) {
    lot.lot_id = `LOT-${lot._id.toString().slice(-8)}`;
  }
  await lot.save();
  return lot;
}

describe("Device control and grid assignment integration", () => {
  test("updates a sensor device with slot target and grid_position", async () => {
    const lot = await createTestLot();
    const createdZone = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone Sensor",
        floor: 1,
        mapLayout: {
          row: 6,
          column: 8,
          layoutData: [],
          slots: [
            { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
          ],
        },
      })
      .expect(201);

    const zoneId = createdZone.body.data.zone_id;

    await request(app)
      .post("/api/devices")
      .send({
        device_id: "DEV-SLOT-1",
        role: "sensor",
        name: "Slot Sensor",
      })
      .expect(201);

    const res = await request(app)
      .put("/api/devices/DEV-SLOT-1")
      .send({
        target: {
          kind: "slot",
          lot_id: lot.lot_id,
          zone_id: zoneId,
          slot_id: "1",
        },
        grid_position: { row: 1, column: 3 },
      })
      .expect(200);

    expect(res.body.data.target).toMatchObject({
      kind: "slot",
      lot_id: lot.lot_id,
      zone_id: zoneId,
      slot_id: "1",
    });
    expect(res.body.data.grid_position).toEqual({ row: 1, column: 3 });
  });

  test("publishes MQTT for a gate controller and persists readable latest_output", async () => {
    jest.spyOn(mqttService, "isAvailable").mockReturnValue(true);
    const publishSpy = jest.spyOn(mqttService, "publish").mockReturnValue(true);

    await request(app)
      .post("/api/devices")
      .send({
        device_id: "DEV-GATE-1",
        role: "gate_controller",
        name: "Gate Controller",
        target: {
          kind: "gate",
          lot_id: "LOT-X",
          zone_id: "ZONE-X",
          gate_id: "GATE-LOT-X-ZONE-X-entry-1-1",
        },
      })
      .expect(201);

    await request(app)
      .post("/api/devices/DEV-GATE-1/control")
      .send({ command: "open" })
      .expect(200);

    expect(publishSpy).toHaveBeenCalledWith(
      "gates/GATE-LOT-X-ZONE-X-entry-1-1/control",
      { command: "open_gate", params: {} }
    );

    const statusRes = await request(app)
      .get("/api/devices/DEV-GATE-1/status")
      .expect(200);

    expect(statusRes.body.data.latest_output).toMatchObject({
      command: "open",
    });
    const persistedRaw = JSON.parse(
      Buffer.from(statusRes.body.data.latest_output.raw, "base64").toString("utf8")
    );
    expect(persistedRaw).toMatchObject({ command: "open", params: {} });
  });

  test("returns 503 for gate control when MQTT is unavailable", async () => {
    jest.spyOn(mqttService, "isAvailable").mockReturnValue(false);

    await request(app)
      .post("/api/devices")
      .send({
        device_id: "DEV-GATE-2",
        role: "gate_controller",
        target: {
          kind: "gate",
          gate_id: "GATE-2",
        },
      })
      .expect(201);

    const res = await request(app)
      .post("/api/devices/DEV-GATE-2/control")
      .send({ command: "close" })
      .expect(503);

    expect(res.body.message).toBe("Device control unavailable");
  });
});
