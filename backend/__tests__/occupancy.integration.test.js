/**
 * Integration tests for occupancy API (POST/GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy).
 * Verifies occupancyService flow: history created, Lot slot updated.
 */
const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");
const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
const { getZoneFromLot, getSlotFromZone } = require("../lib/lotHelpers");

let app;

function authMiddleware(req, res, next) {
  req.user = { id: "int-test-admin", role: "admin" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", authMiddleware, zoneRoutes);
});

beforeEach(async () => {
  await Lot.deleteMany({});
  await SlotOccupancyHistory.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Occupancy Test Lot",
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

async function createTestSlot(lotId, zoneId) {
  const res = await request(app)
    .post(`/api/lots/${lotId}/zones/${zoneId}/slots`)
    .send({ slotNumber: "1", position: { x: 0, y: 0 } })
    .expect(201);
  return res.body.data;
}

describe("POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy", () => {
  test("reports occupied and updates slot isOccupied/status", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({
        status: "occupied",
        detector_id: "detector-iot-1",
        detection_confidence: 0.95,
      })
      .expect(201);

    expect(res.body.message).toBe("Occupancy recorded");
    expect(res.body.data).toMatchObject({
      slot_id: expect.any(String),
      zone_id: zoneId,
      lot_id: lot.lot_id,
      status: "occupied",
    });
    expect(res.body.data.occupancy_history_id).toBeDefined();
    expect(res.body.data.detected_at).toBeDefined();

    const updatedLot = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    const updatedZone = getZoneFromLot(updatedLot, zoneId);
    const updatedSlot = getSlotFromZone(updatedZone, slotId);
    expect(updatedSlot.isOccupied).toBe(true);
    expect(updatedSlot.status).toBe("unavailable");

    const history = await SlotOccupancyHistory.find({
      lot_id: lot.lot_id,
      slot_id: updatedSlot.slot_id || slotId,
    });
    expect(history).toHaveLength(1);
    expect(history[0].status).toBe("occupied");
    expect(history[0].detector_id).toBe("detector-iot-1");
  });

  test("reports vacant and updates slot isOccupied/status", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "occupied" })
      .expect(201);

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "vacant" })
      .expect(201);

    const updatedLot = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    const updatedZone = getZoneFromLot(updatedLot, zoneId);
    const updatedSlot = getSlotFromZone(updatedZone, slotId);
    expect(updatedSlot.isOccupied).toBe(false);
    expect(updatedSlot.status).toBe("available");

    const history = await SlotOccupancyHistory.find({
      lot_id: lot.lot_id,
      slot_id: updatedSlot.slot_id || slotId,
    })
      .sort({ detected_at: -1 })
      .lean();
    expect(history).toHaveLength(2);
    expect(history[0].status).toBe("vacant");
    expect(history[1].status).toBe("occupied");
  });

  test("accepts optional session_id, sensor_id", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({
        status: "occupied",
        session_id: "SES123",
        sensor_id: "sensor-01",
      })
      .expect(201);

    const history = await SlotOccupancyHistory.findOne({
      lot_id: lot.lot_id,
    }).lean();
    expect(history.session_id).toBe("SES123");
    expect(history.sensor_id).toBe("sensor-01");
  });

  test("returns 404 when lot_id does not exist", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    const res = await request(app)
      .post(`/api/lots/LOT_NONEXISTENT/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "occupied" })
      .expect(404);

    expect(res.body.message).toBe("Lot not found");
  });

  test("returns 404 when zone_id does not exist", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/ZONE_NONEXISTENT/slots/${slotId}/occupancy`)
      .send({ status: "occupied" })
      .expect(404);

    expect(res.body.message).toBe("Zone not found");
  });

  test("returns 404 when slot_id does not exist", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/SLOT_NONEXISTENT/occupancy`)
      .send({ status: "occupied" })
      .expect(404);

    expect(res.body.message).toBe("Slot not found");
  });
});

describe("GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy", () => {
  test("returns paginated occupancy history", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "occupied" })
      .expect(201);

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "vacant" })
      .expect(201);

    const res = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .query({ page: 1, limit: 10 })
      .expect(200);

    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination).toMatchObject({
      current_page: 1,
      total_items: 2,
      items_per_page: 10,
    });
    expect(res.body.data[0].status).toBe("vacant");
    expect(res.body.data[1].status).toBe("occupied");
  });

  test("returns 404 when slot does not exist", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();

    const res = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/SLOT_NONEXISTENT/occupancy`)
      .expect(404);

    expect(res.body.message).toBe("Slot not found");
  });
});
