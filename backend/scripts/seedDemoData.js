/**
 * Seed core demo data:
 * - Guest user (DEFAULT_GUEST_USER_ID)
 * - Member user with RFID
 * - GuestCard linked via RFID
 * - Lot with a single zone and simple slot grid
 *
 * Run from backend folder:
 *   node scripts/seedDemoData.js
 *
 * Configure via .env (see backend/.env.example):
 *   DEFAULT_GUEST_USER_ID
 *   SEED_GUEST_PASSWORD
 *   SEED_MEMBER_USER
 *   SEED_MEMBER_PASSWORD
 *   SEED_MEMBER_RFID_1
 *   SEED_GUEST_CARD_ID
 *   SEED_FRESH_GUEST_CARD_ID
 *   SEED_LOT_ID
 */

require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../mongodb");

const User = require("../models/User");
const GuestCard = require("../models/GuestCard");
const Lot = require("../models/Lot");
const Membership = require("../models/Membership");

async function seedMembership() {
  const name = "Standard 30d";
  let membership = await Membership.findOne({ name });
  if (membership) {
    console.log("Membership already exists:", membership.membership_id);
    return membership;
  }

  membership = new Membership({
    name,
    stat: {
      duration: 1,
      price: 200000, // Mongoose will cast to Decimal128
    },
  });
  await membership.save();
  console.log("Created membership plan:", membership.membership_id);
  return membership;
}

async function seedGuestUser() {
  const guestUserId = process.env.DEFAULT_GUEST_USER_ID || "G0000000000";
  let user = await User.findOne({ user_id: guestUserId });
  if (user) {
    console.log("Guest user already exists with user_id:", guestUserId);
    return user;
  }

  const password = process.env.SEED_GUEST_PASSWORD || "guest123";

  user = new User({
    user_id: guestUserId,
    profile: {
      full_name: "Guest User",
      phone: 800000000,
      email: "guest@example.local",
      address: "Guest Street 1",
      sex: "male",
      date_of_birth: new Date("1995-01-01"),
    },
    membership_plan: { status: "no" },
    user_name: "guest-user",
    password,
    guest_type: "walkup",
    rfid_cards: [],
  });

  await user.save();
  console.log("Created guest user with user_id:", user.user_id);
  return user;
}

async function seedMemberUser(membership) {
  const memberUserName = process.env.SEED_MEMBER_USER || "member1";
  let user = await User.findOne({ user_name: memberUserName });
  if (user) {
    console.log("Member user already exists with user_name:", memberUserName);
    return user;
  }

  const password = process.env.SEED_MEMBER_PASSWORD || "member123";
  const rfid = process.env.SEED_MEMBER_RFID_1 || "RFID-MEMBER-001";

  const now = new Date();
  const end = new Date(now);
  end.setMonth(end.getMonth() + 1);

  user = new User({
    profile: {
      full_name: "Member User",
      phone: 810000000,
      email: "member@example.local",
      address: "Member Street 1",
      sex: "female",
      date_of_birth: new Date("1992-02-02"),
    },
    membership_plan: {
      status: "yes",
      plan: membership._id,
      start_date: now,
      end_date: end,
    },
    user_name: memberUserName,
    password,
    guest_type: undefined,
    rfid_cards: [rfid],
  });

  await user.save();
  console.log("Created member user with user_name:", user.user_name, "and RFID:", rfid);
  return user;
}

async function seedGuestCard() {
  const cardId = process.env.SEED_GUEST_CARD_ID || "CARD-GUEST-001";
  let card = await GuestCard.findOne({ card_id: cardId });
  if (card) {
    console.log("GuestCard already exists with card_id:", cardId);
  } else {
    card = new GuestCard({
      card_id: cardId,
      status: "active",
      description: "Demo guest card mapped via DEFAULT_GUEST_USER_ID",
    });
    await card.save();
    console.log("Created GuestCard with card_id:", card.card_id);
  }
  return card;
}

/** Second guest card with no session – for "fresh card" lookup tests (no ongoing session). */
async function seedFreshGuestCard() {
  const cardId = process.env.SEED_FRESH_GUEST_CARD_ID || "CARD-FRESH-001";
  let card = await GuestCard.findOne({ card_id: cardId });
  if (card) {
    console.log("Fresh GuestCard already exists with card_id:", cardId);
    return card;
  }

  card = new GuestCard({
    card_id: cardId,
    status: "active",
    description: "Demo guest card with no session – for lookup-by-rfid 'no ongoing session' tests",
  });

  await card.save();
  console.log("Created fresh GuestCard with card_id:", card.card_id);
  return card;
}

function buildDemoLotPayload() {
  const lotId = process.env.SEED_LOT_ID || "LOT-1";

  const rows = 4;
  const cols = 6;
  const layoutData = [
    { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
    { row: 3, column: 5, type: "exit", span: { rows: 2, cols: 2 } },
    { row: 2, column: 3, type: "road" },
    { row: 2, column: 4, type: "road" },
  ];
  const slots = [
    { slotNumber: "1", slot_type: "regular", status: "available", isOccupied: false, position: { row: 1, column: 3 }, span: { rows: 1, cols: 2 }, slot_id: `${lotId}-Z1-1` },
    { slotNumber: "2", slot_type: "regular", status: "available", isOccupied: false, position: { row: 3, column: 1 }, span: { rows: 1, cols: 2 }, slot_id: `${lotId}-Z1-2` },
  ];

  const zone = {
    zone_id: "ZONE-A-1",
    zoneName: "A",
    floor: 1,
    totalSpace: slots.length,
    mapLayout: {
      row: rows,
      column: cols,
      layoutData,
      slots,
    },
    gates: [
      {
        gateName: "Gate 1",
        gateType: "entry",
        status: "open",
      },
      {
        gateName: "Gate 2",
        gateType: "exit",
        status: "open",
      },
    ],
    lastUpdated: new Date(),
  };

  return {
    lot_id: lotId,
    lotName: "Main Demo Lot",
    address: "123 Demo Parking St",
    capacity: slots.length,
    ongoing_count: 0,
    zones: [zone],
    status: "active",
  };
}

async function seedLot() {
  const lotPayload = buildDemoLotPayload();
  let lot = await Lot.findOne({ lot_id: lotPayload.lot_id });
  if (lot) {
    console.log("Lot already exists with lot_id:", lot.lot_id);
    return lot;
  }

  lot = new Lot(lotPayload);
  await lot.save();
  console.log(
    "Created lot with lot_id:",
    lot.lot_id,
    "zones:",
    lot.zones.length,
    "slots in first zone:",
    lot.zones[0]?.mapLayout?.slots?.length || 0
  );
  return lot;
}

async function seed() {
  await connectDB();

  console.log("Seeding demo data...");

  const membership = await seedMembership();
  const guestUser = await seedGuestUser();
  const memberUser = await seedMemberUser(membership);
  const guestCard = await seedGuestCard();
  const freshGuestCard = await seedFreshGuestCard();
  const lot = await seedLot();

  console.log("Done seeding demo data.");
  console.log("Summary:");
  console.log("  Membership:", membership.membership_id);
  console.log("  Guest user_id:", guestUser.user_id);
  console.log("  Member user_name:", memberUser.user_name);
  console.log("  GuestCard card_id:", guestCard.card_id);
  console.log("  Fresh GuestCard card_id:", freshGuestCard.card_id);
  console.log("  Lot lot_id:", lot.lot_id);

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch((err) => {
  console.error("Error while seeding demo data:", err);
  mongoose.connection.close().finally(() => process.exit(1));
});

