const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const sessionRoutes = require("../routes/SessionRoutes");
const Lot = require("../models/Lot");
const User = require("../models/User");
const Session = require("../models/Session");
const Device = require("../models/Device");

let appKiosk;
let appUser;

function kioskMiddleware(req, res, next) {
  req.user = { id: "int-test-kiosk", role: "kiosk" };
  next();
}

function regularUserMiddleware(req, res, next) {
  req.user = { id: "int-test-user", role: "user" };
  next();
}

beforeAll(async () => {
  await connectDB();

  appKiosk = express();
  appKiosk.use(express.json());
  appKiosk.use("/api/sessions", kioskMiddleware, sessionRoutes);

  appUser = express();
  appUser.use(express.json());
  appUser.use("/api/sessions", regularUserMiddleware, sessionRoutes);
});

beforeEach(async () => {
  await Session.deleteMany({});
  await Lot.deleteMany({});
  await User.deleteMany({});
  await Device.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const base = {
    lot_id: `LOT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    lotName: "Guest Entry Lot",
    address: "Guest Entry Address",
    capacity: 10,
    zones: [
      {
        zone_id: "ZONE-1",
        zoneName: "Zone 1",
        floor: 1,
        totalSpace: 10,
        mapLayout: { row: 1, column: 1, layoutData: [], slots: [] },
        gates: [
          { gateName: "Gate 1", gateType: "entry", status: "closed" },
          { gateName: "Gate 2", gateType: "exit", status: "closed" },
        ],
        lastUpdated: new Date(),
      },
    ],
  };
  const lot = new Lot({ ...base, ...extra });
  await lot.save();
  return lot;
}

async function createGuestUser() {
  const user = new User({
    profile: { full_name: "Guest User", phone: 123456789 },
    password: "password123",
    guest_type: "walkin",
  });
  await user.save();
  return user;
}

describe("Session guest-entry RBAC", () => {
  test("kiosk role can create guest session via /guest-entry", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    const res = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-INT",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Gate 1",
      })
      .expect(201);

    expect(res.body.message).toBe("Session created successfully");
    expect(res.body.data).toMatchObject({
      user_id: user.user_id,
      lot_id: lot.lot_id,
      RFID: "RFID-GUEST-INT",
      status: "ongoing",
    });
  });

  test("missing gate_id is rejected with 400", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    const res = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-NO-GATE",
        user_id: user.user_id,
        lot_id: lot.lot_id,
      })
      .expect(400);

    expect(res.body.message).toMatch(/gate_id|Missing gate/i);
  });

  test("returns 503 when gate has controller device but MQTT is unavailable", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();
    await new Device({
      device_id: "GATE-CTRL-1",
      role: "gate_controller",
      target: { kind: "gate", gate_id: "Gate 1" },
      status: { type: "active" },
    }).save();

    const res = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-GATE-UNAVAIL",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Gate 1",
      })
      .expect(503);

    expect(res.body.message).toMatch(/Gate control unavailable|try again|contact staff/i);
    expect(res.body.code).toBe("GATE_CONTROL_UNAVAILABLE");
    const count = await Session.countDocuments({});
    expect(count).toBe(0);
  });

  test("invalid gate_id (not in lot) is rejected with 400", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    const res = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-BAD-GATE",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Nonexistent Gate",
      })
      .expect(400);

    expect(res.body.message).toMatch(/Gate not found|gate_id/i);
  });

  test("non-privileged user role is forbidden from /guest-entry", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    await request(appUser)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-INT",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Gate 1",
      })
      .expect(403);
  });
});

describe("Session exit atomic cash flow", () => {
  test("kiosk can complete atomic exit with cash_drawer_confirmed", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    const entryRes = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-EXIT",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Gate 1",
      })
      .expect(201);

    const sessionId = entryRes.body.data.session_id;

    const exitRes = await request(appKiosk)
      .post(`/api/sessions/${sessionId}/exit`)
      .send({
        amount: 50000,
        payment_method: "cash",
        payment_data: {
          cash_drawer_confirmed: true,
          confirmed_by: "kiosk-operator-1",
          amount: 50000,
        },
      })
      .expect(200);

    expect(exitRes.body.message).toBe("Exit completed");
    expect(exitRes.body.data.status).toBe("complete");
    expect(exitRes.body.data.bill.status).toBe("paid");
    expect(exitRes.body.data.bill.receipt).toMatchObject({
      provider: "cash",
      confirmed_via: "cash_drawer",
    });
  });

  test("exit with payment_method=cash but without cash_drawer_confirmed is rejected", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    const entryRes = await request(appKiosk)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-EXIT-NO-CONFIRM",
        user_id: user.user_id,
        lot_id: lot.lot_id,
        gate_id: "Gate 1",
      })
      .expect(201);

    const sessionId = entryRes.body.data.session_id;

    const exitRes = await request(appKiosk)
      .post(`/api/sessions/${sessionId}/exit`)
      .send({
        amount: 50000,
        payment_method: "cash",
        payment_data: {},
      })
      .expect(400);

    expect(exitRes.body.message).toMatch(/cash_drawer_confirmed/i);

    const sessionFromDb = await Session.findOne({ session_id: sessionId });
    expect(sessionFromDb.status).toBe("ongoing");
    expect(sessionFromDb.bill.status).toBe("unpaid");
  });
});


