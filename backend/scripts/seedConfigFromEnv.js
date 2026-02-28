/**
 * One-time script to seed the runtime config document from current .env.
 * Use for first deploy or reset. Run from backend folder:
 *
 *   node scripts/seedConfigFromEnv.js
 *
 * Copies all schema keys from process.env (and configSchema defaults for missing)
 * into the configs.runtime document. Does not overwrite existing values by default;
 * use --overwrite to replace the entire doc with env values.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Config = require('../models/Config');
const connectDB = require('../mongodb');

const OVERWRITE = process.argv.includes('--overwrite');

async function seed() {
  await connectDB();

  const fromEnv = Config.buildFromEnv();
  const existing = await Config.findById(Config.DOC_ID).lean().exec();

  let updates;
  if (!existing) {
    updates = fromEnv;
    console.log('No config doc found; creating from env...');
  } else if (OVERWRITE) {
    updates = fromEnv;
    console.log('Overwriting config doc with current env...');
  } else {
    // Merge: only set keys that are in env but missing or empty in store
    updates = {};
    for (const [key, envVal] of Object.entries(fromEnv)) {
      const stored = existing[key];
      if (stored === undefined || stored === null || stored === '') {
        updates[key] = envVal;
      }
    }
    if (Object.keys(updates).length === 0) {
      console.log('Config doc exists and has values; nothing to merge. Use --overwrite to replace.');
      process.exit(0);
      return;
    }
    console.log('Merging', Object.keys(updates).length, 'keys from env into existing config...');
  }

  await Config.updateRuntimeConfig(updates);
  console.log('Config seeded successfully.');
  console.log('Keys updated:', Object.keys(updates).join(', '));
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
