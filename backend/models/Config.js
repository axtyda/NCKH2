/**
 * Runtime config store: single document holding all backend settings.
 * Document _id: 'runtime'. Keys come from configSchema; values are merged
 * with env/defaults by config service. Used for persistent storage and PATCH.
 */
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { KEY_TO_ENV, getSchema, getDefaults, isKeyInSchema } = require('../lib/configSchema');

const DOC_ID = 'runtime';

/**
 * Schema allows arbitrary keys from configSchema.
 * strict: false so we can store any key without defining it in the schema.
 */
const ConfigSchema = new Schema(
  { _id: { type: String, default: DOC_ID } },
  {
    strict: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

/**
 * Load runtime config document from DB. Returns null if not found.
 */
async function findRuntimeDoc() {
  const Config = mongoose.model('Config');
  return Config.findById(DOC_ID).lean().exec();
}

/**
 * Update config document with given keys. Only schema keys are written.
 * Upserts if doc does not exist.
 */
async function updateRuntimeConfig(updates) {
  const Config = mongoose.model('Config');
  const filtered = {};
  for (const [key, value] of Object.entries(updates)) {
    if (isKeyInSchema(key)) filtered[key] = value;
  }
  if (Object.keys(filtered).length === 0) return null;

  const doc = await Config.findByIdAndUpdate(
    DOC_ID,
    { $set: filtered },
    { upsert: true, new: true, runValidators: false }
  ).lean().exec();

  return doc;
}

/**
 * Build initial config from current process.env for seeding.
 * Uses KEY_TO_ENV and configSchema defaults for missing env values.
 */
function buildFromEnv() {
  const schema = getSchema();
  const defaults = getDefaults();
  const result = {};

  for (const [key, meta] of Object.entries(schema)) {
    const envName = KEY_TO_ENV[key];
    if (!envName) continue;

    const envVal = process.env[envName];
    if (envVal !== undefined && envVal !== '') {
      if (meta.type === 'number') result[key] = Number(envVal);
      else if (meta.type === 'boolean') result[key] = envVal === 'true' || envVal === '1';
      else result[key] = String(envVal).trim();
    } else if (defaults[key] !== undefined) {
      result[key] = defaults[key];
    }
  }

  return result;
}

module.exports = mongoose.model('Config', ConfigSchema);
module.exports.DOC_ID = DOC_ID;
module.exports.findRuntimeDoc = findRuntimeDoc;
module.exports.updateRuntimeConfig = updateRuntimeConfig;
module.exports.buildFromEnv = buildFromEnv;
