const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");

let app;

function adminMiddleware(req, res, next) {
  req.user = { id: "int-test-admin", role: "admin" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", adminMiddleware, zoneRoutes);
});

beforeEach(async () => {
  await Lot.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe("Zone floor integration - POST /api/lots/:lot_id/zones", () => {
  async function createTestLot(extra = {}) {
    const lot = new Lot({
      lotName: "Floor Test Lot",
      address: "Test Address",
      capacity: 500,
      ...extra,
    });
    if (!lot.lot_id) {
      const suffix = lot._id.toString().slice(-8);
      lot.lot_id = `LOT${suffix}`;
    }
    await lot.save();
    return lot;
  }

  test("default floor when no floor or floorIntent is provided is 1", async () => {
    const lot = await createTestLot();

    const createRes = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Default Zone" })
      .expect(201);

    expect(createRes.body.data.floor).toBe(1);

    const listRes = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones`)
      .expect(200);

    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].floor).toBe(1);
  });

  test("auto-next-upper assigns next highest floor", async () => {
    const lot = await createTestLot();

    // Seed two zones at floors 1 and 3
    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "F1", floor: 1 })
      .expect(201);

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "F3", floor: 3 })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Next Upper", floorIntent: "auto-next-upper" })
      .expect(201);

    expect(res.body.data.floor).toBe(4);
  });

  test("auto-next-lower uses -1 when there are no existing floors", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Basement", floorIntent: "auto-next-lower" })
      .expect(201);

    expect(res.body.data.floor).toBe(-1);
  });

  test("auto-next-lower uses -1 when there are only positive floors", async () => {
    const lot = await createTestLot();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "F1", floor: 1 })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Basement", floorIntent: "auto-next-lower" })
      .expect(201);

    expect(res.body.data.floor).toBe(-1);
  });

  test("auto-next-lower extends existing negative floors", async () => {
    const lot = await createTestLot();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "B1", floor: -1 })
      .expect(201);

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "B2", floorIntent: "auto-next-lower" })
      .expect(201);

    const listRes = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones`)
      .expect(200);

    const floors = listRes.body.data.map((z) => z.floor).sort((a, b) => a - b);
    expect(floors).toContain(-1);
    expect(floors).toContain(-2);
  });

  test("explicit negative floor is preserved exactly", async () => {
    const lot = await createTestLot();

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Explicit B2", floor: -2 })
      .expect(201);

    const res = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones`)
      .expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].floor).toBe(-2);
  });

  test("sequential auto-next-upper calls produce increasing floors for the same lot", async () => {
    const lot = await createTestLot();

    // First zone at default floor 1
    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Base" })
      .expect(201);

    // Two subsequent zones using auto-next-upper
    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Upper 1", floorIntent: "auto-next-upper" })
      .expect(201);

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Upper 2", floorIntent: "auto-next-upper" })
      .expect(201);

    const res = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones`)
      .expect(200);

    const floors = res.body.data.map((z) => z.floor).sort((a, b) => a - b);
    expect(floors).toEqual([1, 2, 3]);
  });
});

