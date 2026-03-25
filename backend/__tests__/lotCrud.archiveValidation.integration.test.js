const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const lotRoutes = require("../routes/LotRoutes");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");

let app;

function adminMiddleware(req, res, next) {
  req.user = { id: "int-test-admin", role: "admin" };
  next();
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", adminMiddleware, zoneRoutes);
  app.use("/api/lots", adminMiddleware, lotRoutes);
});

beforeEach(async () => {
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createArchivedLotWithZone() {
  const lot = new Lot({
    lot_id: "LOT-ARCHIVED-1",
    lotName: "Archived Lot",
    address: "Archived Address",
    capacity: 10,
    status: "archived",
    archived_at: new Date(),
    zones: [
      {
        zone_id: "Z1",
        zoneName: "Zone A",
        floor: 1,
        totalSpace: 1,
        mapLayout: {
          row: 2,
          column: 2,
          layoutData: [],
          slots: [
            {
              slot_id: "SLOT-1",
              slotNumber: "1",
              slot_type: "regular",
              status: "available",
              isOccupied: false,
              position: { row: 1, column: 1 },
              span: { rows: 1, cols: 2 },
            },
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

describe("Lot CRUD validation and archive mutation guards", () => {
  test("rejects protected fields when creating a lot", async () => {
    const res = await request(app)
      .post("/api/lots")
      .send({
        lotName: "Protected Field Lot",
        address: "Test Address",
        capacity: 5,
        status: "archived",
        ongoing_count: 99,
      })
      .expect(400);

    expect(res.body.message).toContain("cannot be set");
    expect(await Lot.countDocuments({})).toBe(0);
  });

  test("rejects non-positive capacity on create", async () => {
    const res = await request(app)
      .post("/api/lots")
      .send({
        lotName: "Zero Capacity Lot",
        address: "Test Address",
        capacity: 0,
      })
      .expect(400);

    expect(res.body.message).toBe("Invalid lot data");
    expect(res.body.error).toContain("capacity");
    expect(await Lot.countDocuments({})).toBe(0);
  });

  test("returns a clear 409 when lot_id is duplicated", async () => {
    await request(app)
      .post("/api/lots")
      .send({
        lot_id: "LOT-MANUAL-1",
        lotName: "First Lot",
        address: "Address A",
        capacity: 5,
      })
      .expect(201);

    const res = await request(app)
      .post("/api/lots")
      .send({
        lot_id: "LOT-MANUAL-1",
        lotName: "Second Lot",
        address: "Address B",
        capacity: 8,
      })
      .expect(409);

    expect(res.body).toEqual({ message: "Lot ID already exists" });
  });

  test("rejects negative capacity on update and keeps DB unchanged", async () => {
    const createRes = await request(app)
      .post("/api/lots")
      .send({
        lotName: "Normal Lot",
        address: "Address A",
        capacity: 5,
      })
      .expect(201);

    const lotId = createRes.body.data.lot_id;
    const res = await request(app)
      .put(`/api/lots/${lotId}`)
      .send({ capacity: -1 })
      .expect(400);

    const lot = await Lot.findOne({ lot_id: lotId }).lean();
    expect(res.body.message).toBe("Invalid lot data");
    expect(lot.capacity).toBe(5);
  });

  test("rejects updating an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .put(`/api/lots/${lot.lot_id}`)
      .send({ address: "New Address" })
      .expect(409, { message: "Lot is archived and cannot be modified" });

    const persisted = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    expect(persisted.address).toBe("Archived Address");
  });

  test("rejects creating a zone inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Zone B", floor: 2 })
      .expect(409, { message: "Lot is archived and cannot be modified" });

    const persisted = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    expect(persisted.zones).toHaveLength(1);
  });

  test("rejects updating a zone inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .put(`/api/lots/${lot.lot_id}/zones/Z1`)
      .send({ zoneName: "Zone Updated" })
      .expect(409, { message: "Lot is archived and cannot be modified" });

    const persisted = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    expect(persisted.zones[0].zoneName).toBe("Zone A");
  });

  test("rejects updating zone layout inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/Z1/layout`)
      .send({
        row: 2,
        column: 2,
        layoutData: [],
        slots: [],
      })
      .expect(409, { message: "Lot is archived and cannot be modified" });
  });

  test("rejects deleting a zone inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .delete(`/api/lots/${lot.lot_id}/zones/Z1`)
      .expect(409, { message: "Lot is archived and cannot be modified" });

    const persisted = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    expect(persisted.zones).toHaveLength(1);
  });

  test("rejects creating a slot inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/Z1/slots`)
      .send({ slotNumber: "2", position: { row: 2, column: 1 } })
      .expect(409, { message: "Lot is archived and cannot be modified" });
  });

  test("rejects updating a slot inside an archived lot", async () => {
    const lot = await createArchivedLotWithZone();

    await request(app)
      .patch(`/api/lots/${lot.lot_id}/zones/Z1/slots/SLOT-1`)
      .send({ status: "unavailable" })
      .expect(409, { message: "Lot is archived and cannot be modified" });

    const persisted = await Lot.findOne({ lot_id: lot.lot_id }).lean();
    expect(persisted.zones[0].mapLayout.slots[0].status).toBe("available");
  });
});
