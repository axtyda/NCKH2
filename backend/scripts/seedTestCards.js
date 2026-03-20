/**
 * Script tạo thẻ RFID test trong bảng MembershipCard
 * Chạy: node scripts/seedTestCards.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const MembershipCard = require('../models/MembershipCard');
const connectDB = require('../mongodb');

const TEST_CARDS = [
  { card_id: 'TEST-CARD-001', status: 'available', batch_id: 'test' },
  { card_id: 'TEST-CARD-002', status: 'available', batch_id: 'test' },
  { card_id: 'TEST-CARD-003', status: 'available', batch_id: 'test' },
];

async function seed() {
  await connectDB();
  let inserted = 0, skipped = 0;

  for (const card of TEST_CARDS) {
    const exists = await MembershipCard.findOne({ card_id: card.card_id });
    if (exists) {
      console.log(`[SKIP] ${card.card_id} đã tồn tại (status: ${exists.status})`);
      skipped++;
    } else {
      await MembershipCard.create(card);
      console.log(`[OK]   ${card.card_id} đã được tạo`);
      inserted++;
    }
  }

  console.log(`\nXong! Đã thêm: ${inserted}, Bỏ qua: ${skipped}`);
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
