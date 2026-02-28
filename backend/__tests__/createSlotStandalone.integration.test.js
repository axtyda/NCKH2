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
    lotName: "Slot Test Lot",
    address: "Test Address",
    capacity: 10,
    ...extra,
  });
  if (!lot.lot_id) {
    lot.lot_id = `LOT-${lot._id.toString().slice(-8)}`;
  }
  await lot.save();
  return lot;
}

async function createTestZone(lotId) {
  const res = await request(app)
    .post(`/api/lots/${lotId}/zones`)
    .send({ zoneName: "Zone A", floor: 1 })
    .expect(201);
  return res.body.data;
}

describe("POST /api/lots/:lot_id/zones/:zone_id/slots (create slot standalone)", () => {
  test("creates a slot and returns 201 with slot data", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({
        slotNumber: "1",
        position: { x: 0, y: 0 },
      })
      .expect(201);

    expect(res.body.message).toBe("Slot created");
    expect(res.body.data).toMatchObject({
      slotNumber: "1",
      slot_type: "regular",
      status: "available",
      isOccupied: false,
      position: { row: 0, column: 0 },
      zone_id: zoneId,
    });
    expect(res.body.data.slot_id).toBeDefined();

    const slotsRes = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .expect(200);
    expect(slotsRes.body.data).toHaveLength(1);
    expect(slotsRes.body.data[0].slotNumber).toBe("1");
  });

  test("accepts position as { row, column }", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({
        slotNumber: "2",
        position: { row: 1, column: 2 },
      })
      .expect(201);

    expect(res.body.data.position).toEqual({ row: 1, column: 2 });
  });

  test("returns 400 when slotNumber is missing", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ position: { x: 0, y: 0 } })
      .expect(400);

    expect(res.body.message).toContain("slotNumber");
  });

  test("returns 400 when position is missing", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1" })
      .expect(400);

    expect(res.body.message).toContain("position");
  });

  test("returns 400 when grid position conflicts with existing slot", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "2", position: { x: 0, y: 0 } })
      .expect(400);

    expect(res.body.message).toContain("grid position");
  });

  test("returns 404 when lot_id does not exist", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(app)
      .post(`/api/lots/LOT_NONEXISTENT/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(404);
  });

  test("returns 404 when zone_id does not exist", async () => {
    const lot = await createTestLot();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/ZONE_NONEXISTENT/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(404);
  });

  test("returns 400 when lot capacity would be exceeded", async () => {
    const lot = await createTestLot({ capacity: 1 });
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "2", position: { x: 1, y: 1 } })
      .expect(400);

    expect(res.body.message).toContain("capacity");
  });

  test("returns 403 when user is not admin", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(appUser)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(403);
  });

  test("returns 400 when slotNumber contains non-digits", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "A1", position: { x: 0, y: 0 } })
      .expect(400);

    expect(res.body.message).toContain("digits only");
  });

  test("returns 400 when slotNumber is duplicate in zone", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 0, y: 0 } })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots`)
      .send({ slotNumber: "1", position: { x: 1, y: 1 } })
      .expect(400);

    expect(res.body.message).toContain("already exists");
  });
});
