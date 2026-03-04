const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const authRoutes = require("../routes/authRoutes");
const sessionRoutes = require("../routes/SessionRoutes");
const { authenticate } = require("../middleware/auth");
const User = require("../models/User");
const Session = require("../models/Session");
const RefreshToken = require("../models/RefreshToken");

let app;

function addRequestId(req, res, next) {
  req.id = req.id || "auth-test-request";
  next();
}

beforeAll(async () => {
  // Ensure JWT secret is available via configService.get('jwt_secret')
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

  await connectDB();

  app = express();
  app.use(express.json());
  app.use(addRequestId);
  app.use("/api/auth", authRoutes);
  // Minimal sessions route wiring to verify authenticate() with user tokens
  app.use("/api/sessions", authenticate, sessionRoutes);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    RefreshToken.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function registerUser(overrides = {}) {
  const payload = {
    user_name: "testuser",
    password: "Passw0rd!",
    profile: {
      email: "test@example.com",
      phone: 123456789,
    },
    ...overrides,
  };

  const res = await request(app)
    .post("/api/auth/register")
    .send(payload)
    .expect(201);

  return res.body;
}

describe("AuthController unit-style tests via HTTP", () => {
  test("successful registration creates user with hashed password and returns tokens", async () => {
    const body = await registerUser();

    expect(body.success).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.user).toBeDefined();
    expect(body.data.token).toBeDefined();
    expect(body.data.accessToken).toBeDefined();
    expect(body.data.refreshToken).toBeDefined();

    const user = await User.findOne({ "profile.email": "test@example.com" }).lean();
    expect(user).not.toBeNull();
    expect(user.user_name).toBe("testuser");
    // Password should be hashed (not equal to plain text)
    expect(user.password).not.toBe("Passw0rd!");

    const refreshCount = await RefreshToken.countDocuments({ user_id: user.user_id });
    expect(refreshCount).toBe(1);
  });

  test("successful login with valid credentials returns JWT and safe user data", async () => {
    await registerUser();

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "test@example.com", password: "Passw0rd!" })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toBeDefined();
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });

  test("login with invalid password returns 401 and does not issue token", async () => {
    await registerUser();

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "test@example.com", password: "wrong-password" })
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid credentials/i);
  });

  test("login with non-existent user returns 401", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "no-such-user@example.com", password: "whatever" })
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid credentials/i);
  });

  test("refresh endpoint exchanges refresh token for new access token", async () => {
    const body = await registerUser();
    const { refreshToken } = body.data;

    const res = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });

  test("refresh with invalid token returns 401", async () => {
    const res = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: "invalid-refresh-token" })
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/refresh token/i);
  });
});

describe("Auth integration with /api/sessions and authenticate middleware", () => {
  test("unauthenticated request to /api/sessions is rejected with 401", async () => {
    const res = await request(app).get("/api/sessions").expect(401);
    expect(res.body.success).toBe(false);
  });

  test("authenticated user sees only their own sessions from /api/sessions", async () => {
    const regA = await registerUser({
      user_name: "userA",
      profile: { email: "userA@example.com" },
    });
    const regB = await registerUser({
      user_name: "userB",
      profile: { email: "userB@example.com" },
    });

    const userAId = regA.data.user.user_id;
    const userBId = regB.data.user.user_id;

    // Create sessions for both users directly in DB
    await Session.create([
      { RFID: "RFID-A1", user_id: userAId, lot_id: "LOT-A" },
      { RFID: "RFID-A2", user_id: userAId, lot_id: "LOT-B" },
      { RFID: "RFID-B1", user_id: userBId, lot_id: "LOT-A" },
    ]);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "userA@example.com", password: "Passw0rd!" })
      .expect(200);

    const accessToken = loginRes.body.data.accessToken;

    const res = await request(app)
      .get("/api/sessions")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    const data = res.body.data;
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBe(2);
    data.forEach((session) => {
      expect(session.user_id).toBe(userAId);
    });
  });
});

