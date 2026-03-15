/**
 * Integration tests: GET/PUT /users/:uid self-update and preferences (mobile settings feature).
 * See docs/ai/testing/feature-mobile-settings.md and docs/ai/design/feature-mobile-settings.md.
 *
 * Uses fake auth middleware (X-Test-User-Id, X-Test-User-Role) to simulate self vs admin vs other user.
 */
const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const userRoutes = require("../routes/users");
const User = require("../models/User");
const { allowSelfOrAdminUser } = require("../middleware/auth");

/** Test auth: set req.user from headers so we can simulate self/admin/other without JWT. */
function testAuth(req, res, next) {
  const id = req.headers["x-test-user-id"];
  const role = req.headers["x-test-user-role"] || "user";
  if (!id) {
    return res.status(401).json({ success: false, message: "Missing X-Test-User-Id" });
  }
  req.user = { id, role };
  next();
}

let app;

beforeAll(async () => {
  await connectDB();
  app = express();
  app.use(express.json());
  app.use("/users", testAuth, userRoutes);
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

function authAs(userId, role = "user") {
  const agent = request(app);
  return {
    get: (path) => agent.get(path).set("X-Test-User-Id", userId).set("X-Test-User-Role", role),
    put: (path) => agent.put(path).set("X-Test-User-Id", userId).set("X-Test-User-Role", role),
  };
}

describe("GET /users/:uid (self or admin)", () => {
  test("returns profile and preferences without password when requesting own uid", async () => {
    const user = await User.create({
      profile: { full_name: "Alice", email: "alice@example.com", phone: 111 },
      user_name: "alice",
      password: "secret123",
      preferences: { notify_session_start: true, notify_session_end: false, notify_membership_expiry: true },
    });
    const uid = user.user_id;

    const res = await authAs(uid).get(`/users/${uid}`).expect(200);

    expect(res.body).toHaveProperty("user_id", uid);
    expect(res.body).toHaveProperty("user_name", "alice");
    expect(res.body.profile).toMatchObject({ full_name: "Alice", email: "alice@example.com" });
    expect(res.body.preferences).toMatchObject({
      notify_session_start: true,
      notify_session_end: false,
      notify_membership_expiry: true,
    });
    expect(res.body).not.toHaveProperty("password");
  });

  test("returns 403 when non-admin user requests another user's uid", async () => {
    const userA = await User.create({
      profile: { full_name: "User A" },
      user_name: "usera",
      password: "pass",
    });
    const userB = await User.create({
      profile: { full_name: "User B" },
      user_name: "userb",
      password: "pass",
    });

    await authAs(userA.user_id).get(`/users/${userB.user_id}`).expect(403);
  });

  test("admin can GET any user and response has no password", async () => {
    const user = await User.create({
      profile: { full_name: "Target" },
      user_name: "target",
      password: "secret",
    });
    const uid = user.user_id;

    const res = await authAs(uid, "admin").get(`/users/${uid}`).expect(200);

    expect(res.body.user_id).toBe(uid);
    expect(res.body).not.toHaveProperty("password");
  });

  test("returns 404 for unknown uid", async () => {
    await authAs("UIDnonexistent").get("/users/UIDnonexistent").expect(404);
  });
});

describe("PUT /users/:uid (self-update allowlist)", () => {
  test("self can update profile (full_name, email, phone) but not user_name", async () => {
    const user = await User.create({
      profile: { full_name: "Old Name", email: "old@example.com", phone: 999 },
      user_name: "oldname",
      password: "secret",
    });
    const uid = user.user_id;

    const res = await authAs(uid)
      .put(`/users/${uid}`)
      .send({
        profile: { full_name: "New Name", email: "new@example.com", phone: 888 },
      })
      .expect(200);

    expect(res.body.profile.full_name).toBe("New Name");
    expect(res.body.profile.email).toBe("new@example.com");
    expect(res.body.profile.phone).toBe(888);
    expect(res.body.user_name).toBe("oldname"); // unchanged; self cannot update user_name
    expect(res.body).not.toHaveProperty("password");

    const fromDb = await User.findOne({ user_id: uid }).lean();
    expect(fromDb.profile.full_name).toBe("New Name");
    expect(fromDb.user_name).toBe("oldname");
  });

  test("self cannot change user_name via PUT (allowlist omits it)", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "original_username",
      password: "p",
    });
    const uid = user.user_id;

    await authAs(uid)
      .put(`/users/${uid}`)
      .send({ user_name: "attempted_new_name", profile: { full_name: "Updated" } })
      .expect(200);

    const fromDb = await User.findOne({ user_id: uid }).lean();
    expect(fromDb.user_name).toBe("original_username");
    expect(fromDb.profile.full_name).toBe("Updated");
  });

  test("self can update preferences and they persist", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "prefuser",
      password: "p",
    });
    const uid = user.user_id;

    await authAs(uid)
      .put(`/users/${uid}`)
      .send({
        preferences: {
          notify_session_start: false,
          notify_session_end: true,
          notify_membership_expiry: false,
        },
      })
      .expect(200);

    const getRes = await authAs(uid).get(`/users/${uid}`).expect(200);
    expect(getRes.body.preferences).toMatchObject({
      notify_session_start: false,
      notify_session_end: true,
      notify_membership_expiry: false,
    });
  });

  test("self cannot update membership_plan or rfid_cards via PUT", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "memberuser",
      password: "p",
    });
    const uid = user.user_id;

    const res = await authAs(uid)
      .put(`/users/${uid}`)
      .send({
        membership_plan: { status: "yes" },
        profile: { full_name: "Updated" },
      })
      .expect(400);

    expect(res.body.error).toMatch(/membership_plan and rfid_cards cannot be updated here/);

    const fromDb = await User.findOne({ user_id: uid }).lean();
    expect(fromDb.membership_plan.status).toBe("no");
    expect(fromDb.profile.full_name).not.toBe("Updated");
  });

  test("self cannot change password without current_password", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "pwuser",
      password: "oldpass",
    });
    const uid = user.user_id;

    const res = await authAs(uid)
      .put(`/users/${uid}`)
      .send({ password: "newpass" })
      .expect(400);

    expect(res.body.error).toMatch(/current_password is required/);
  });

  test("self gets 400 when current_password is wrong", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "pwuser2",
      password: "correct",
    });
    const uid = user.user_id;

    const res = await authAs(uid)
      .put(`/users/${uid}`)
      .send({ password: "newpass", current_password: "wrong" })
      .expect(400);

    expect(res.body.error).toMatch(/Current password is incorrect/);
  });

  test("self can change password with correct current_password", async () => {
    const user = await User.create({
      profile: { full_name: "U" },
      user_name: "pwuser3",
      password: "oldpass",
    });
    const uid = user.user_id;

    const res = await authAs(uid)
      .put(`/users/${uid}`)
      .send({ password: "newpass", current_password: "oldpass" })
      .expect(200);

    expect(res.body).not.toHaveProperty("password");

    const fromDb = await User.findOne({ user_id: uid });
    const match = await fromDb.comparePassword("newpass");
    expect(match).toBe(true);
  });

  test("non-self non-admin gets 403 on PUT", async () => {
    const userA = await User.create({
      profile: { full_name: "A" },
      user_name: "a",
      password: "p",
    });
    const userB = await User.create({
      profile: { full_name: "B" },
      user_name: "b",
      password: "p",
    });

    await authAs(userA.user_id)
      .put(`/users/${userB.user_id}`)
      .send({ profile: { full_name: "Hacked" } })
      .expect(403);

    const fromDb = await User.findOne({ user_id: userB.user_id }).lean();
    expect(fromDb.profile.full_name).toBe("B");
  });
});
