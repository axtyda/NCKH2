/**
 * Integration tests for Kiosk available-slots endpoint.
 * Verifies Kiosk and Guidance return equivalent slot data for same filters.
 */
const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const kioskRoutes = require("../routes/kioskRoutes");
const guidanceRoutes = require("../routes/guidanceRoutes");
const Lot = require("../models/Lot");
const Kiosk = require("../models/Kiosk");

let app;

function authMiddleware(req, res, next) {
  req.user = { id: "int-test-user", role: "kiosk" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/kiosks", authMiddleware, kioskRoutes);
  app.use("/api/guidance", authMiddleware, guidanceRoutes);
});

beforeEach(async () => {
  await Lot.deleteMany({});
  await Kiosk.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLotWithZones() {
  const lot = new Lot({
    lot_id: `LOT-KIO-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    lotName: "Kiosk Test Lot",
    address: "Test",
    capacity: 10,
    zones: [
      {
        zone_id: "ZONE-A",
        zoneName: "Zone A",
        floor: 1,
        totalSpace: 3,
        mapLayout: {
          row: 2,
          column: 2,
          layoutData: [],
          slots: [
            { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            { slotNumber: "3", slot_id: "SLOT-3", slot_type: "disabled", status: "available", position: { row: 2, column: 1 }, isOccupied: false },
          ],
        },
        gates: [],
        lastUpdated: new Date(),
      },
      {
        zone_id: "ZONE-B",
        zoneName: "Zone B",
        floor: 2,
        totalSpace: 2,
        mapLayout: {
          row: 1,
          column: 1,
          layoutData: [],
          slots: [
            { slotNumber: "4", slot_id: "SLOT-4", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slotNumber: "5", slot_id: "SLOT-5", slot_type: "regular", status: "available", position: { row: 2, column: 1 }, isOccupied: false },
          ],
        },
        gates: [],
        lastUpdated: new Date(),
      },
    ],
  });
  await lot.save();
  return lot;
}

describe("GET /api/kiosks/:kiosk_id/available-slots", () => {
  test("returns 200 with flat slots", async () => {
    const lot = await createTestLotWithZones();
    const kiosk = new Kiosk({ lot_id: lot.lot_id, kiosk_type: "combined" });
    await kiosk.save();

    const res = await request(app)
      .get(`/api/kiosks/${kiosk.kiosk_id}/available-slots`)
      .expect(200);

    expect(res.body.message).toBe("Available slots");
    expect(res.body.data.lot_id).toBe(lot.lot_id);
    expect(res.body.data.slots).toHaveLength(5);
  });

  test("returns 404 when kiosk not found", async () => {
    await request(app).get("/api/kiosks/INVALID-KIOSK/available-slots").expect(404);
  });

  test("filters by floor - same slots as Guidance for floor filter", async () => {
    const lot = await createTestLotWithZones();
    const kiosk = new Kiosk({ lot_id: lot.lot_id, kiosk_type: "combined" });
    await kiosk.save();

    const kioskRes = await request(app)
      .get(`/api/kiosks/${kiosk.kiosk_id}/available-slots`)
      .query({ floor: 2 })
      .expect(200);

    const guidanceRes = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .query({ floor: 2 })
      .expect(200);

    const kioskSlotIds = new Set(kioskRes.body.data.slots.map((s) => s.slot_id));
    const guidanceSlotIds = new Set(
      guidanceRes.body.data.zones.flatMap((z) => z.slots.map((s) => s.slot_id))
    );
    expect(kioskSlotIds).toEqual(guidanceSlotIds);
  });

  test("filters by slot_type - same slots as Guidance", async () => {
    const lot = await createTestLotWithZones();
    const kiosk = new Kiosk({ lot_id: lot.lot_id, kiosk_type: "combined" });
    await kiosk.save();

    const kioskRes = await request(app)
      .get(`/api/kiosks/${kiosk.kiosk_id}/available-slots`)
      .query({ slot_type: "disabled" })
      .expect(200);

    const guidanceRes = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .query({ slot_type: "disabled" })
      .expect(200);

    const kioskSlotIds = new Set(kioskRes.body.data.slots.map((s) => s.slot_id));
    const guidanceSlotIds = new Set(
      guidanceRes.body.data.zones.flatMap((z) => z.slots.map((s) => s.slot_id))
    );
    expect(kioskSlotIds).toEqual(guidanceSlotIds);
    expect(kioskRes.body.data.slots).toHaveLength(1);
  });
});
