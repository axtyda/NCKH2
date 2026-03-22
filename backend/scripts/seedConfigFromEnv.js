/**
 * One-time script to seed the runtime config document from current .env.
 * Run from backend folder (recommended):
 *
 *   node scripts/seedConfigFromEnv.js
 *
 * Or from repo root:
 *
 *   node backend/scripts/seedConfigFromEnv.js
 *
 * Loads backend/.env explicitly (same as server.js), not cwd-relative .env.
 *
 * Copies all keys defined in lib/configSchema.js via Config.buildFromEnv(), including
 * e.g. MOBILE_APP_DEEP_LINK_BASE → mobile_app_deep_link_base, EXPO_DEEP_LINK_BASE,
 * SEPAY_RETURN_URL, SePay keys, etc.
 *
 * Merge behavior (default): only fills keys that are missing or empty string in the DB.
 * - Use --overwrite to replace the entire runtime doc from current env + defaults.
 * - Use --env-override-keys=a,b,c (comma-separated schema keys, e.g. mobile_app_deep_link_base)
 *   to pull those keys from .env even when the DB already has a non-empty value (e.g. new LAN IP).
 *
 * After changing restart_required keys, restart the API process so configService reloads.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Config = require('../models/Config');
const connectDB = require('../mongodb');
const { KEY_TO_ENV } = require('../lib/configSchema');

const OVERWRITE = process.argv.includes('--overwrite');

const envOverrideArg = process.argv.find((a) => a.startsWith('--env-override-keys='));
const ENV_OVERRIDE_KEYS = envOverrideArg
  ? envOverrideArg
      .slice('--env-override-keys='.length)
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
  : [];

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
    // Merge: fill missing/empty store keys from fromEnv; optional forced keys from .env
    updates = {};
    for (const [key, envVal] of Object.entries(fromEnv)) {
      const envName = KEY_TO_ENV[key];
      const rawEnv = envName ? process.env[envName] : undefined;
      const forceFromEnv =
        ENV_OVERRIDE_KEYS.includes(key) && rawEnv !== undefined && String(rawEnv).trim() !== '';

      if (forceFromEnv) {
        updates[key] = envVal;
        continue;
      }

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
