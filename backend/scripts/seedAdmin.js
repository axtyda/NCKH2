/**
 * One-time script to create the first admin user (no auth required).
 * Run from backend folder: node scripts/seedAdmin.js
 *
 * Configure credentials via env vars (see backend/.env.example):
 *   SEED_ADMIN_USER
 *   SEED_ADMIN_PASSWORD
 *   SEED_ADMIN_FULL_NAME
 *   SEED_ADMIN_PHONE
 *   SEED_ADMIN_EMAIL
 *   SEED_ADMIN_ADDRESS
 *   SEED_ADMIN_SEX
 *   SEED_ADMIN_DOB
 */
require("dotenv").config();
const mongoose = require("mongoose");
const Admin = require("../models/Admin");

const connectDB = require("../mongodb");

const TEST_ADMIN = {
  user_name: process.env.SEED_ADMIN_USER || "admin",
  password: process.env.SEED_ADMIN_PASSWORD || "admin123",
  super_admin: true,  // ← ADD THIS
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
  console.log(
    "  (password comes from SEED_ADMIN_PASSWORD, or defaults to 'admin123' for development)"
  );
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
