const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const sessionRoutes = require("../routes/SessionRoutes");
const Lot = require("../models/Lot");
const User = require("../models/User");
const Session = require("../models/Session");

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
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Guest Entry Lot",
    address: "Guest Entry Address",
    capacity: 10,
    ...extra,
  });
  if (!lot.lot_id) {
    const suffix = lot._id.toString().slice(-8);
    lot.lot_id = `LOT${suffix}`;
  }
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

  test("non-privileged user role is forbidden from /guest-entry", async () => {
    const lot = await createTestLot();
    const user = await createGuestUser();

    await request(appUser)
      .post("/api/sessions/guest-entry")
      .send({
        RFID: "RFID-GUEST-INT",
        user_id: user.user_id,
        lot_id: lot.lot_id,
      })
      .expect(403);
  });
}
);

