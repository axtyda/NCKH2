/**
 * One-time script to create the first test admin (no auth required).
 * Run from backend folder: node scripts/seedAdmin.js
 * Change the credentials below before running, or set env vars.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const Admin = require("../models/Admin");

const connectDB = require("../mongodb");

const TEST_ADMIN = {
  user_name: process.env.SEED_ADMIN_USER || "admin",
  password: process.env.SEED_ADMIN_PASSWORD || "admin123",
  profile: {
    full_name: process.env.SEED_ADMIN_FULL_NAME || "Test Admin",
    phone: Number(process.env.SEED_ADMIN_PHONE || "900000000"),
    email: (process.env.SEED_ADMIN_EMAIL || "admin@test.local").toLowerCase(),
    address: process.env.SEED_ADMIN_ADDRESS || "123 Test St",
    sex: (process.env.SEED_ADMIN_SEX || "male").toLowerCase(),
    date_of_birth: process.env.SEED_ADMIN_DOB ? new Date(process.env.SEED_ADMIN_DOB) : new Date("1990-01-01"),
  },
};

async function seed() {
  await connectDB();
  const existing = await Admin.findOne({ user_name: TEST_ADMIN.user_name });
  if (existing) {
    console.log("Admin already exists with user_name:", TEST_ADMIN.user_name);
    process.exit(0);
    return;
  }
  const admin = new Admin(TEST_ADMIN);
  await admin.save();
  console.log("Created test admin:");
  console.log("  user_name:", admin.user_name);
  console.log("  admin_id:", admin.admin_id);
  console.log("  profile.email:", admin.profile?.email);
  console.log("  (password is either in .env or default as 'admin123')");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
