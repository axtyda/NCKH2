/**
 * Integration tests for Guidance API: available-slots, assign-slot, route.
 * Uses seeded lot with zones/slots; mock auth for requests.
 */
const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const guidanceRoutes = require("../routes/guidanceRoutes");
const Lot = require("../models/Lot");

let app;

function authMiddleware(req, res, next) {
  req.user = { id: "int-test-user", role: "kiosk" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/guidance", authMiddleware, guidanceRoutes);
});

beforeEach(async () => {
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

/**
 * Create test lot with 2 zones, multiple slots (mix regular, disabled).
 * Zone 1: slots 1, 2 (regular), slot 3 (disabled)
 * Zone 2: slots 4, 5 (regular)
 */
async function createTestLotWithZonesAndSlots(overrides = {}) {
  const lot = new Lot({
    lot_id: `LOT-GUID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    lotName: "Guidance Test Lot",
    address: "Test Address",
    capacity: 20,
    zones: [
      {
        zone_id: "ZONE-A-1",
        zoneName: "Zone A",
        floor: 1,
        totalSpace: 5,
        mapLayout: {
          row: 4,
          column: 4,
          layoutData: [],
          slots: [
            { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            { slotNumber: "3", slot_id: "SLOT-3", slot_type: "disabled", status: "available", position: { row: 2, column: 1 }, isOccupied: false },
          ],
        },
        gates: [{ gateName: "Entry A", gateType: "entry", status: "open" }],
        lastUpdated: new Date(),
      },
      {
        zone_id: "ZONE-B-1",
        zoneName: "Zone B",
        floor: 2,
        totalSpace: 3,
        mapLayout: {
          row: 2,
          column: 2,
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
    ...overrides,
  });
  await lot.save();
  return lot;
}

describe("GET /api/guidance/lots/:lot_id/available-slots", () => {
  test("returns 200 with zones and slots structure", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .expect(200);

    expect(res.body.message).toBe("Available slots by zone");
    expect(res.body.data).toMatchObject({ lot_id: lot.lot_id });
    expect(res.body.data.zones).toHaveLength(2);

    const zoneA = res.body.data.zones.find((z) => z.zone_id === "ZONE-A-1" || z.zoneName === "Zone A");
    expect(zoneA).toBeDefined();
    expect(zoneA.available_count).toBe(3);
    expect(zoneA.slots).toHaveLength(3);
    expect(zoneA.floor).toBe(1);

    const zoneB = res.body.data.zones.find((z) => z.zone_id === "ZONE-B-1" || z.zoneName === "Zone B");
    expect(zoneB).toBeDefined();
    expect(zoneB.available_count).toBe(2);
    expect(zoneB.floor).toBe(2);
  });

  test("returns 404 when lot_id does not exist", async () => {
    await request(app)
      .get("/api/guidance/lots/INVALID-LOT-999/available-slots")
      .expect(404);
  });

  test("filters by zone_id when provided", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .query({ zone_id: "ZONE-A-1" })
      .expect(200);

    expect(res.body.data.zones).toHaveLength(1);
    expect(res.body.data.zones[0].zone_id).toBe("ZONE-A-1");
    expect(res.body.data.zones[0].available_count).toBe(3);
  });

  test("filters by floor when provided", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .query({ floor: 2 })
      .expect(200);

    expect(res.body.data.zones).toHaveLength(1);
    expect(res.body.data.zones[0].floor).toBe(2);
    expect(res.body.data.zones[0].zone_id).toBe("ZONE-B-1");
  });

  test("filters by slot_type when provided", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/available-slots`)
      .query({ slot_type: "disabled" })
      .expect(200);

    const zoneA = res.body.data.zones.find((z) => z.zone_id === "ZONE-A-1");
    expect(zoneA).toBeDefined();
    expect(zoneA.available_count).toBe(1);
    expect(zoneA.slots[0].slot_type).toBe("disabled");
  });
});

describe("POST /api/guidance/lots/:lot_id/assign-slot", () => {
  test("returns 200 with assigned slot when slots available", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .post(`/api/guidance/lots/${lot.lot_id}/assign-slot`)
      .send({})
      .expect(200);

    expect(res.body.message).toBe("Slot assigned");
    expect(res.body.data.assigned).toBeDefined();
    expect(res.body.data.assigned).toMatchObject({
      slot_id: expect.any(String),
      slot_number: expect.any(String),
      zone_id: expect.any(String),
      zone_name: expect.any(String),
      floor: expect.any(Number),
      position: expect.any(Object),
    });
    expect(res.body.data.assigned.reserved_until).toBeDefined();
    expect(new Date(res.body.data.assigned.reserved_until).getTime()).toBeGreaterThan(Date.now());
  });

  test("sequential assign-slot excludes reserved slot from next call", async () => {
    const lot = await createTestLotWithZonesAndSlots({
      zones: [
        {
          zone_id: "ZONE-RACE",
          zoneName: "Race Zone",
          floor: 1,
          totalSpace: 2,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
              { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const res1 = await request(app).post(`/api/guidance/lots/${lot.lot_id}/assign-slot`).send({});
    const res2 = await request(app).post(`/api/guidance/lots/${lot.lot_id}/assign-slot`).send({});

    expect(res1.body.data.assigned.slot_id).not.toBe(res2.body.data.assigned.slot_id);
  });

  test("returns 200 with assigned: null when no slots available", async () => {
    const lot = await createTestLotWithZonesAndSlots({
      zones: [
        {
          zone_id: "ZONE-EMPTY",
          zoneName: "Empty Zone",
          floor: 1,
          totalSpace: 2,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              { slotNumber: "1", slot_type: "regular", status: "unavailable", position: { row: 1, column: 1 }, isOccupied: false },
              { slotNumber: "2", slot_type: "regular", status: "unavailable", position: { row: 1, column: 2 }, isOccupied: false },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const res = await request(app)
      .post(`/api/guidance/lots/${lot.lot_id}/assign-slot`)
      .send({})
      .expect(200);

    expect(res.body.message).toBe("No available slots");
    expect(res.body.data.assigned).toBeNull();
  });

  test("returns 404 when lot_id does not exist", async () => {
    await request(app)
      .post("/api/guidance/lots/INVALID-LOT-999/assign-slot")
      .send({})
      .expect(404);
  });

  test("respects preferred_slot_type", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .post(`/api/guidance/lots/${lot.lot_id}/assign-slot`)
      .send({ preferred_slot_type: "disabled" })
      .expect(200);

    expect(res.body.data.assigned.slot_type).toBe("disabled");
    expect(res.body.data.assigned.slot_number).toBe("3");
  });
});

describe("GET /api/guidance/lots/:lot_id/route", () => {
  test("returns 200 with directions when slot_id valid", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/route`)
      .query({ slot_id: "SLOT-1" })
      .expect(200);

    expect(res.body.message).toBe("Route info");
    expect(res.body.data.destination).toMatchObject({
      slot_id: "SLOT-1",
      slot_number: "1",
      zone_id: "ZONE-A-1",
      zone_name: "Zone A",
    });
    expect(res.body.data.directions).toContain("Zone A");
    expect(res.body.data.directions).toContain("Slot 1");
  });

  test("returns 400 when slot_id missing", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    const res = await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/route`)
      .expect(400);

    expect(res.body.message).toBe("slot_id required");
  });

  test("returns 404 when lot not found", async () => {
    await request(app)
      .get("/api/guidance/lots/INVALID-LOT-999/route")
      .query({ slot_id: "SLOT-1" })
      .expect(404);
  });

  test("returns 404 when slot not in lot", async () => {
    const lot = await createTestLotWithZonesAndSlots();

    await request(app)
      .get(`/api/guidance/lots/${lot.lot_id}/route`)
      .query({ slot_id: "NONEXISTENT-SLOT" })
      .expect(404);
  });
});
