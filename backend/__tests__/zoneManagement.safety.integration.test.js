const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");
const Device = require("../models/Device");
const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");

let app;
let appUser;

function adminMiddleware(req, res, next) {
  req.user = { id: "zone-safety-admin", role: "admin", super_admin: true };
  next();
}

function userMiddleware(req, res, next) {
  req.user = { id: "zone-safety-user", role: "user" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", adminMiddleware, zoneRoutes);

  appUser = express();
  appUser.use(express.json());
  appUser.use("/api/lots/:lot_id/zones", userMiddleware, zoneRoutes);
});

beforeEach(async () => {
  await Device.deleteMany({});
  await SlotOccupancyHistory.deleteMany({});
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Zone Safety Lot",
    address: "Test Address",
    capacity: 20,
    ...extra,
  });
  if (!lot.lot_id) {
    lot.lot_id = `LOT-${lot._id.toString().slice(-8)}`;
  }
  await lot.save();
  return lot;
}

describe("Zone management safety regressions", () => {
  test("rejects negative totalSpace when creating a zone", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "NEG",
        floor: 1,
        totalSpace: -1,
        mapLayout: { row: 4, column: 4, layoutData: [], slots: [] },
      })
      .expect(400);

    expect(res.body.message).toMatch(/totalSpace/i);
  });

  test("rejects a 0x0 grid when creating a zone", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "ZERO",
        floor: 1,
        totalSpace: 0,
        mapLayout: { row: 0, column: 0, layoutData: [], slots: [] },
      })
      .expect(400);

    expect(res.body.message).toMatch(/row and column/i);
  });

  test("rejects negative totalSpace when updating a zone", async () => {
    const lot = await createTestLot();
    const created = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone A",
        floor: 1,
        totalSpace: 5,
        mapLayout: { row: 4, column: 4, layoutData: [], slots: [] },
      })
      .expect(201);

    const zoneId = created.body.data.zone_id;
    const res = await request(app)
      .put(`/api/lots/${lot.lot_id}/zones/${zoneId}`)
      .send({ totalSpace: -5 })
      .expect(400);

    expect(res.body.message).toMatch(/totalSpace/i);
  });

  test("requires admin for mutating zone routes", async () => {
    const lot = await createTestLot();

    await request(appUser)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Nope", floor: 1, mapLayout: { row: 4, column: 4, layoutData: [], slots: [] } })
      .expect(403);
  });

  test("rejects layoutData items that overlap each other", async () => {
    const lot = await createTestLot();
    const created = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone B",
        floor: 1,
        totalSpace: 4,
        mapLayout: { row: 4, column: 4, layoutData: [], slots: [] },
      })
      .expect(201);

    const zoneId = created.body.data.zone_id;
    const res = await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send({
        row: 4,
        column: 4,
        layoutData: [
          { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
          { row: 3, column: 3, type: "exit", span: { rows: 2, cols: 2 } },
          { row: 2, column: 2, type: "road" },
          { row: 2, column: 2, type: "road", direction: "up" },
        ],
        slots: [],
      })
      .expect(400);

    expect(res.body.message).toMatch(/overlap/i);
  });

  test("preserves live occupancy state when saving a stale layout snapshot", async () => {
    const lot = await createTestLot();
    const created = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone C",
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

    const zoneId = created.body.data.zone_id;
    const staleLayout = JSON.parse(JSON.stringify(created.body.data.mapLayout));

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/1/occupancy`)
      .send({ status: "occupied" })
      .expect(201);

    await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(staleLayout)
      .expect(200);

    const lotDoc = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    const slot = lotDoc.zones[0].mapLayout.slots[0];
    expect(slot.isOccupied).toBe(true);
    expect(slot.status).toBe("unavailable");
  });

  test("deleting a zone detaches devices assigned inside that zone", async () => {
    const lot = await createTestLot();
    const created = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone Devices",
        floor: 1,
        mapLayout: {
          row: 6,
          column: 8,
          layoutData: [
            { row: 5, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
            { row: 5, column: 4, type: "exit", span: { rows: 2, cols: 2 } },
          ],
          slots: [
            { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
          ],
        },
      })
      .expect(201);

    const zoneId = created.body.data.zone_id;

    await Device.create([
      {
        device_id: "DEV-ZONE-SENSOR",
        role: "sensor",
        target: {
          kind: "slot",
          lot_id: lot.lot_id,
          zone_id: zoneId,
          slot_id: `SLOT-${zoneId}-1`,
        },
        grid_position: { row: 1, column: 3 },
      },
      {
        device_id: "DEV-ZONE-GATE",
        role: "gate_controller",
        target: {
          kind: "gate",
          lot_id: lot.lot_id,
          zone_id: zoneId,
          gate_id: `GATE-${lot.lot_id}-${zoneId}-entry-5-1`,
        },
        grid_position: { row: 5, column: 1 },
      },
      {
        device_id: "DEV-LOT-FREE",
        role: "sensor",
        target: {
          kind: "lot",
          lot_id: lot.lot_id,
        },
      },
    ]);

    await request(app)
      .delete(`/api/lots/${lot.lot_id}/zones/${zoneId}`)
      .expect(200);

    const [sensor, gate, lotScopedDevice] = await Promise.all([
      Device.findOne({ device_id: "DEV-ZONE-SENSOR" }).lean(),
      Device.findOne({ device_id: "DEV-ZONE-GATE" }).lean(),
      Device.findOne({ device_id: "DEV-LOT-FREE" }).lean(),
    ]);

    expect(sensor.target).toMatchObject({ kind: "lot", lot_id: lot.lot_id });
    expect(sensor.target.zone_id).toBeUndefined();
    expect(sensor.target.slot_id).toBeUndefined();
    expect(sensor.grid_position).toBeUndefined();

    expect(gate.target).toMatchObject({ kind: "lot", lot_id: lot.lot_id });
    expect(gate.target.zone_id).toBeUndefined();
    expect(gate.target.gate_id).toBeUndefined();
    expect(gate.grid_position).toBeUndefined();

    expect(lotScopedDevice.target).toMatchObject({ kind: "lot", lot_id: lot.lot_id });
  });
});
