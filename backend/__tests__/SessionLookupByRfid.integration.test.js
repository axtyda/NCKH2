/**
 * Integration tests for GET /api/sessions/lookup-by-rfid.
 * Requires MongoDB; uses real SessionService and SessionController.
 */
const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const configService = require("../services/configService");
const sessionRoutes = require("../routes/SessionRoutes");
const { errorHandler } = require("../middleware/errorHandler");
const Lot = require("../models/Lot");
const User = require("../models/User");
const Session = require("../models/Session");
const GuestCard = require("../models/GuestCard");
const Membership = require("../models/Membership");

let app;
const authMiddleware = (req, res, next) => {
  req.user = { id: "int-test-admin", role: "admin" };
  req.id = "test-req-id";
  next();
};

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/sessions", authMiddleware, sessionRoutes);
  app.use(errorHandler);
});

beforeEach(async () => {
  configService.__resetForTests();
  await Session.deleteMany({});
  await GuestCard.deleteMany({});
  await Lot.deleteMany({});
  await User.deleteMany({});
  await Membership.deleteMany({});
  delete process.env.DEFAULT_GUEST_USER_ID;
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lot_id: extra.lot_id || `LOT-${Date.now()}`,
    lotName: "Lookup Test Lot",
    address: "Lookup Address",
    capacity: 10,
    ...extra,
  });
  await lot.save();
  return lot;
}

async function createGuestUser(userId = null) {
  const user = new User({
    user_id: userId || `G${Date.now()}`,
    profile: { full_name: "Guest User", phone: 800000001 },
    password: "guest123",
    guest_type: "walkin",
  });
  await user.save();
  return user;
}

async function createGuestCard(cardId, description = "Test guest card") {
  const card = new GuestCard({
    card_id: cardId,
    status: "active",
    description,
  });
  await card.save();
  return card;
}

async function createOngoingSession({ user_id, lot_id, RFID = "CARD-LOOKUP" }) {
  const session = new Session({
    RFID,
    user_id,
    lot_id,
    status: "ongoing",
    bill: { currency: "VND", status: "unpaid", amount: 0 },
    events: [{ type: "entry", timestamp: new Date(), payload: {} }],
  });
  await session.save();
  return session;
}

async function createMembershipPlan() {
  const plan = new Membership({
    name: "Test Monthly",
    stat: { duration: 1, price: 200000 },
  });
  await plan.save();
  return plan;
}

async function createMemberUserWithRfid(rfid, userId = null) {
  const plan = await createMembershipPlan();
  const now = new Date();
  const end = new Date(now);
  end.setMonth(end.getMonth() + 1);
  const user = new User({
    user_id: userId || `M${Date.now()}`,
    profile: { full_name: "Member User", phone: 810000001, email: `member-${Date.now()}@test.local` },
    password: "member123",
    user_name: `member-${Date.now()}`,
    membership_plan: {
      status: "yes",
      plan: plan._id,
      start_date: now,
      end_date: end,
    },
    rfid_cards: [rfid],
  });
  await user.save();
  return user;
}

describe("GET /api/sessions/lookup-by-rfid", () => {
  test("missing rfid query returns 400", async () => {
    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid")
      .expect(400);

    expect(res.body.message).toMatch(/rfid/);
  });

  test("empty rfid query returns 400", async () => {
    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid?rfid=   ")
      .expect(400);

    expect(res.body.message).toMatch(/rfid/);
  });

  test("valid guest RFID with one ongoing session returns 200 and session in data", async () => {
    const lot = await createTestLot();
    const guestUser = await createGuestUser("G-LOOKUP-GUEST");
    process.env.DEFAULT_GUEST_USER_ID = guestUser.user_id;
    await createGuestCard("CARD-LOOKUP-1");
    await createOngoingSession({
      user_id: guestUser.user_id,
      lot_id: lot.lot_id,
      RFID: "CARD-LOOKUP-1",
    });

    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid?rfid=CARD-LOOKUP-1")
      .expect(200);

    expect(res.body.message).toMatch(/Ongoing sessions found/i);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      user_id: guestUser.user_id,
      lot_id: lot.lot_id,
      status: "ongoing",
    });
    expect(res.body.data[0].user).toBeDefined();
    expect(res.body.data[0].user).not.toHaveProperty("password");
  });

  test("valid guest RFID with no ongoing session returns 200 and empty data", async () => {
    const guestUser = await createGuestUser("G-FRESH");
    process.env.DEFAULT_GUEST_USER_ID = guestUser.user_id;
    await createGuestCard("CARD-FRESH");

    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid?rfid=CARD-FRESH")
      .expect(200);

    expect(res.body.message).toMatch(/No ongoing session/i);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(0);
  });

  test("unknown RFID returns 200 with empty data (no enumeration)", async () => {
    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid?rfid=UNKNOWN-RFID-999")
      .expect(200);

    expect(res.body).toHaveProperty("message", "No ongoing session for this RFID");
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(0);
  });

  test("valid member RFID with one ongoing session returns 200 and session in data", async () => {
    const lot = await createTestLot();
    const memberRfid = "RFID-MEMBER-LOOKUP-1";
    const memberUser = await createMemberUserWithRfid(memberRfid, "M-LOOKUP-MEMBER");
    await createOngoingSession({
      user_id: memberUser.user_id,
      lot_id: lot.lot_id,
      RFID: memberRfid,
    });

    const res = await request(app)
      .get(`/api/sessions/lookup-by-rfid?rfid=${encodeURIComponent(memberRfid)}`)
      .expect(200);

    expect(res.body.message).toMatch(/Ongoing sessions found/i);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      user_id: memberUser.user_id,
      lot_id: lot.lot_id,
      status: "ongoing",
    });
  });

  test("optional lot_id filters sessions by lot", async () => {
    const lot1 = await createTestLot({ lot_id: "LOT-A" });
    const lot2 = await createTestLot({ lot_id: "LOT-B" });
    const guestUser = await createGuestUser("G-MULTI");
    process.env.DEFAULT_GUEST_USER_ID = guestUser.user_id;
    await createGuestCard("CARD-MULTI");
    await createOngoingSession({
      user_id: guestUser.user_id,
      lot_id: lot1.lot_id,
      RFID: "CARD-MULTI",
    });
    await createOngoingSession({
      user_id: guestUser.user_id,
      lot_id: lot2.lot_id,
      RFID: "CARD-MULTI",
    });

    const res = await request(app)
      .get("/api/sessions/lookup-by-rfid?rfid=CARD-MULTI&lot_id=LOT-A")
      .expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].lot_id).toBe("LOT-A");
  });
});
