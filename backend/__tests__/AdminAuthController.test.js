const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const adminRoutes = require("../routes/admins");
const settingsRoutes = require("../routes/settingsRoutes");
const { authUnlessAdminLogin, authenticate } = require("../middleware/auth");
const Admin = require("../models/Admin");
const AdminRefreshToken = require("../models/AdminRefreshToken");

let app;

function addRequestId(req, res, next) {
  req.id = req.id || "admin-auth-test-request";
  next();
}

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";
  await connectDB();

  app = express();
  app.use(express.json());
  app.use(addRequestId);
  app.use("/api/admins", authUnlessAdminLogin, adminRoutes);
  app.use("/api/settings", authenticate, settingsRoutes);
});

beforeEach(async () => {
  await Promise.all([Admin.deleteMany({}), AdminRefreshToken.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.connection.close();
});

async function createAdmin(overrides = {}) {
  const admin = new Admin({
    user_name: "admin",
    password: "Passw0rd!",
    profile: {
      full_name: "Test Admin",
      phone: 900000000,
      email: "admin@test.local",
      address: "123 Test St",
      sex: "male",
      date_of_birth: "1990-01-01T00:00:00.000Z",
    },
    ...overrides,
  });
  await admin.save();
  return admin;
}

describe("Admin auth flow", () => {
  test("admin login returns token + refreshToken", async () => {
    await createAdmin();

    const res = await request(app)
      .post("/api/admins/login")
      .send({ user_name: "admin", password: "Passw0rd!" })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });

  test("admin refresh rotates refresh token", async () => {
    await createAdmin();
    const login = await request(app)
      .post("/api/admins/login")
      .send({ user_name: "admin", password: "Passw0rd!" })
      .expect(200);

    const refreshRes = await request(app)
      .post("/api/admins/refresh")
      .send({ refreshToken: login.body.data.refreshToken })
      .expect(200);

    expect(refreshRes.body.success).toBe(true);
    expect(refreshRes.body.data.accessToken).toBeDefined();
    expect(refreshRes.body.data.refreshToken).toBeDefined();
    expect(refreshRes.body.data.refreshToken).not.toBe(login.body.data.refreshToken);
  });

  test("invalid admin refresh token returns 401", async () => {
    const res = await request(app)
      .post("/api/admins/refresh")
      .send({ refreshToken: "invalid-refresh-token" })
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/refresh token/i);
  });

  test("admin token can access /api/settings/me", async () => {
    await createAdmin();
    const login = await request(app)
      .post("/api/admins/login")
      .send({ user_name: "admin", password: "Passw0rd!" })
      .expect(200);

    const accessToken = login.body.data.accessToken;
    const res = await request(app)
      .get("/api/settings/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.theme).toBeDefined();
  });
});
