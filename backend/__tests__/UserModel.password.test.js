const mongoose = require("mongoose");

const connectDB = require("../mongodb");
const User = require("../models/User");

beforeAll(async () => {
  await connectDB();
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe("User model password hashing and comparison", () => {
  test("password is hashed on create", async () => {
    const plainPassword = "MySecret123!";

    const user = new User({
      profile: { full_name: "Test User", email: "hash@example.com" },
      password: plainPassword,
    });

    await user.save();

    const fromDb = await User.findOne({ "profile.email": "hash@example.com" }).lean();
    expect(fromDb).not.toBeNull();
    expect(fromDb.password).toBeDefined();
    expect(fromDb.password).not.toBe(plainPassword);
  });

  test("comparePassword correctly validates correct and incorrect passwords", async () => {
    const plainPassword = "AnotherSecret!";

    const user = new User({
      profile: { full_name: "Compare User", email: "compare@example.com" },
      password: plainPassword,
    });

    await user.save();

    const fresh = await User.findOne({ "profile.email": "compare@example.com" });
    expect(await fresh.comparePassword(plainPassword)).toBe(true);
    expect(await fresh.comparePassword("wrong-password")).toBe(false);
  });
});

