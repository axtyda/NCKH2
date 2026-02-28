const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");

let app;
let appUser;

function adminMiddleware(req, res, next) {
  req.user = { id: "int-test-admin", role: "admin" };
  next();
}

function userMiddleware(req, res, next) {
  req.user = { id: "int-test-user", role: "user" };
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
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Patch Layout Lot",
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

async function createTestZone(lotId, withLayout = false) {
  const body = withLayout
    ? {
        zoneName: "Zone A",
        floor: 1,
        mapLayout: {
          row: 4,
          column: 6,
          layoutData: [
            { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
            { row: 3, column: 5, type: "exit", span: { rows: 2, cols: 2 } },
          ],
          slots: [{ slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" }],
        },
      }
    : { zoneName: "Zone A", floor: 1 };
  const res = await request(app)
    .post(`/api/lots/${lotId}/zones`)
    .send(body)
    .expect(201);
  return res.body.data;
}

/** Valid 6×8 layout: entry, exit, roads, two slots (no overlaps). */
const validLayoutBody = {
  row: 6,
  column: 8,
  layoutData: [
    { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
    { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
    { row: 1, column: 7, type: "road" },
    { row: 2, column: 4, type: "road" },
  ],
  slots: [
    { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
    { slotNumber: "2", position: { row: 1, column: 5 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
  ],
};

describe("PATCH /api/lots/:lot_id/zones/:zone_id/layout", () => {
  test("happy path: updates zone layout (size, layoutData, slots) and returns 200", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(validLayoutBody)
      .expect(200);

    expect(res.body.message).toBe("Zone layout updated");
    expect(res.body.data.mapLayout).toBeDefined();
    expect(res.body.data.mapLayout.row).toBe(6);
    expect(res.body.data.mapLayout.column).toBe(8);
    expect(res.body.data.mapLayout.layoutData).toHaveLength(4);
    expect(res.body.data.mapLayout.slots).toHaveLength(2);

    const getRes = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones/${zoneId}`)
      .expect(200);
    expect(getRes.body.data.mapLayout.row).toBe(6);
    expect(getRes.body.data.mapLayout.column).toBe(8);
    expect(getRes.body.data.mapLayout.layoutData).toHaveLength(4);
    expect(getRes.body.data.mapLayout.slots).toHaveLength(2);
  });

  test("returns 400 when layoutData overlaps slot cells", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const overlappingBody = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 1, column: 3, type: "road" },
      ],
      slots: [{ slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" }],
    };

    const res = await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(overlappingBody)
      .expect(400);

    expect(res.body.message).toMatch(/overlaps/);
  });

  test("returns 400 when layoutData has non-empty array but missing entry", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const noEntryBody = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 1, column: 1, type: "road" },
      ],
      slots: [],
    };

    const res = await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(noEntryBody)
      .expect(400);

    expect(res.body.message).toMatch(/entry/);
  });

  test("returns 400 when slots overlap each other", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const overlappingSlotsBody = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
      ],
      slots: [
        { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
        { slotNumber: "2", position: { row: 1, column: 4 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
      ],
    };

    const res = await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(overlappingSlotsBody)
      .expect(400);

    expect(res.body.message).toMatch(/overlap/);
  });

  test("returns 404 when zone does not exist", async () => {
    const lot = await createTestLot();

    await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/ZONE_NONEXISTENT/layout`)
      .send(validLayoutBody)
      .expect(404);
  });

  test("returns 403 when user is not admin", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(appUser)
      .patch(`/api/lots/${lot.lot_id}/zones/${zoneId}/layout`)
      .send(validLayoutBody)
      .expect(403);
  });
});
