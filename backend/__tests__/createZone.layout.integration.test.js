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

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Layout Test Lot",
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

/** 6×8 grid, 1-based. Entry (1,1) 2×2, exit (5,7) 2×2. Slots (1,3)-(1,4) and (1,5)-(1,6). Roads/wall avoid slot and entry/exit cells. */
const validMapLayout = {
  row: 6,
  column: 8,
  layoutData: [
    { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
    { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
    { row: 1, column: 7, type: "road" },
    { row: 2, column: 4, type: "road" },
    { row: 3, column: 4, type: "wall" },
  ],
  slots: [
    { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
    { slotNumber: "2", position: { row: 1, column: 5 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
  ],
};

describe("POST /api/lots/:lot_id/zones - createZone with layoutData and slot span", () => {
  test("happy path: creates zone with layoutData (road, wall, entry, exit) and slots with span", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({
        zoneName: "Zone A",
        floor: 1,
        mapLayout: validMapLayout,
      })
      .expect(201);

    expect(res.body.message).toBe("Zone created");
    expect(res.body.data.zoneName).toBe("Zone A");
    expect(res.body.data.mapLayout).toBeDefined();
    expect(res.body.data.mapLayout.row).toBe(6);
    expect(res.body.data.mapLayout.column).toBe(8);
    expect(res.body.data.mapLayout.layoutData).toHaveLength(5);
    expect(res.body.data.mapLayout.slots).toHaveLength(2);

    const entry = res.body.data.mapLayout.layoutData.find((d) => d.type === "entry");
    const exit = res.body.data.mapLayout.layoutData.find((d) => d.type === "exit");
    expect(entry).toMatchObject({ row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } });
    expect(exit).toMatchObject({ row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } });

    const slot1 = res.body.data.mapLayout.slots.find((s) => s.slotNumber === "1");
    expect(slot1.position).toEqual({ row: 1, column: 3 });
    expect(slot1.span).toEqual({ rows: 1, cols: 2 });

    const getRes = await request(app)
      .get(`/api/lots/${lot.lot_id}/zones`)
      .expect(200);
    expect(getRes.body.data).toHaveLength(1);
    expect(getRes.body.data[0].mapLayout.layoutData).toHaveLength(5);
  });

  test("returns 400 when layoutData overlaps slot cells", async () => {
    const lot = await createTestLot();
    const overlappingLayout = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 1, column: 3, type: "road" }, // overlaps slot A-1 at (1,3)
      ],
      slots: [
        { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" },
      ],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Overlap Zone", floor: 1, mapLayout: overlappingLayout })
      .expect(400);

    expect(res.body.message).toContain("overlaps");
  });

  test("returns 400 when layoutData has non-empty array but missing entry", async () => {
    const lot = await createTestLot();
    const noEntry = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 1, column: 1, type: "road" },
      ],
      slots: [],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "No Entry", floor: 1, mapLayout: noEntry })
      .expect(400);

    expect(res.body.message).toMatch(/entry/);
  });

  test("returns 400 when layoutData has non-empty array but missing exit", async () => {
    const lot = await createTestLot();
    const noExit = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 1, column: 3, type: "road" },
      ],
      slots: [],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "No Exit", floor: 1, mapLayout: noExit })
      .expect(400);

    expect(res.body.message).toMatch(/exit/);
  });

  test("returns 400 when layoutData has invalid type", async () => {
    const lot = await createTestLot();
    const badType = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 2, column: 2, type: "invalid_type" },
      ],
      slots: [],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Bad Type", floor: 1, mapLayout: badType })
      .expect(400);

    expect(res.body.message).toMatch(/type/);
  });

  test("returns 400 when layoutData cell is out of bounds", async () => {
    const lot = await createTestLot();
    const outOfBounds = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        { row: 10, column: 1, type: "road" }, // row 10 > 6
      ],
      slots: [],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Out of Bounds", floor: 1, mapLayout: outOfBounds })
      .expect(400);

    expect(res.body.message).toMatch(/bounds|out of/);
  });

  test("returns 400 when slot span is out of bounds", async () => {
    const lot = await createTestLot();
    const slotOutOfBounds = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
      ],
      slots: [
        { slotNumber: "1", position: { row: 1, column: 8 }, span: { rows: 1, cols: 2 }, slot_type: "regular" }, // (1,8),(1,9) - col 9 > 8
      ],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Slot OOB", floor: 1, mapLayout: slotOutOfBounds })
      .expect(400);

    expect(res.body.message).toMatch(/bounds|out of/);
  });

  test("returns 400 when slots overlap each other", async () => {
    const lot = await createTestLot();
    const overlappingSlots = {
      row: 6,
      column: 8,
      layoutData: [
        { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
        { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
      ],
      slots: [
        { slotNumber: "1", position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_type: "regular" }, // (1,3),(1,4)
        { slotNumber: "2", position: { row: 1, column: 4 }, span: { rows: 1, cols: 2 }, slot_type: "regular" }, // (1,4),(1,5) - (1,4) shared
      ],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Slots Overlap", floor: 1, mapLayout: overlappingSlots })
      .expect(400);

    expect(res.body.message).toMatch(/overlap|Slots overlap/);
  });

  test("backward compatibility: slots without span get default span and zone is created", async () => {
    const lot = await createTestLot();
    const noSpanInRequest = {
      row: 4,
      column: 6,
      layoutData: [],
      slots: [
        { slotNumber: "1", position: { row: 1, column: 1 }, slot_type: "regular" },
        { slotNumber: "2", position: { row: 1, column: 3 }, slot_type: "regular" },
      ],
    };

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Legacy Slots", floor: 1, mapLayout: noSpanInRequest })
      .expect(201);

    expect(res.body.data.mapLayout.slots).toHaveLength(2);
    res.body.data.mapLayout.slots.forEach((slot) => {
      expect(slot.span).toEqual({ rows: 1, cols: 2 });
    });
    expect(res.body.data.mapLayout.slots[0].slotNumber).toBe("1");
    expect(res.body.data.mapLayout.slots[1].slotNumber).toBe("2");
  });

  test("auto-assigns zone letter A when zoneName not specified (first zone)", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ floor: 1 })
      .expect(201);

    expect(res.body.data.zoneName).toBe("A");
  });

  test("auto-assigns zone letter B when zoneName not specified (second zone)", async () => {
    const lot = await createTestLot();
    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ floor: 1 })
      .expect(201);

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ floor: 1 })
      .expect(201);

    expect(res.body.data.zoneName).toBe("B");
  });

  test("zone without mapLayout (minimal body) still creates zone with default mapLayout", async () => {
    const lot = await createTestLot();

    const res = await request(app)
      .post(`/api/lots/${lot.lot_id}/zones`)
      .send({ zoneName: "Minimal Zone", floor: 1 })
      .expect(201);

    expect(res.body.data.zoneName).toBe("Minimal Zone");
    expect(res.body.data.mapLayout).toBeDefined();
    expect(Array.isArray(res.body.data.mapLayout.layoutData)).toBe(true);
    expect(res.body.data.mapLayout.layoutData).toHaveLength(0);
    expect(Array.isArray(res.body.data.mapLayout.slots)).toBe(true);
    expect(res.body.data.mapLayout.slots).toHaveLength(0);
  });
});
