const express = require("express");
const request = require("supertest");
const settingsRoutes = require("../routes/settingsRoutes");
const User = require("../models/User");

jest.mock("../models/User");

function authAsUser(req, res, next) {
  req.user = { id: "UID123", role: "user" };
  next();
}

describe("Settings routes /api/settings/me", () => {
  let app;

  beforeEach(() => {
    jest.clearAllMocks();
    app = express();
    app.use(express.json());
    app.use("/api/settings", authAsUser, settingsRoutes);
  });

  test("GET /api/settings/me returns theme for current user", async () => {
    User.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        user_id: "UID123",
        preferences: { theme: "dark" },
      }),
    });

    const res = await request(app).get("/api/settings/me").expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ theme: "dark" });
    expect(User.findOne).toHaveBeenCalledWith({ user_id: "UID123" });
  });

  test("GET /api/settings/me falls back to system theme", async () => {
    User.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ user_id: "UID123", preferences: {} }),
    });

    const res = await request(app).get("/api/settings/me").expect(200);
    expect(res.body.data).toEqual({ theme: "system" });
  });

  test("PUT /api/settings/me validates theme", async () => {
    const res = await request(app).put("/api/settings/me").send({ theme: "blue" }).expect(400);
    expect(res.body.success).toBe(false);
  });

  test("PUT /api/settings/me updates and persists theme", async () => {
    const save = jest.fn().mockResolvedValue();
    const userDoc = {
      preferences: { notify_session_start: true, theme: "light" },
      save,
    };
    User.findOne.mockResolvedValue(userDoc);

    const res = await request(app).put("/api/settings/me").send({ theme: "dark" }).expect(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(userDoc.preferences.theme).toBe("dark");
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ theme: "dark" });
  });
});

