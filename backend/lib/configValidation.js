/**
 * Validate PATCH /api/config payload: only schema keys, correct types and enums.
 * Returns { valid, errors, coerced }. coerced is the object to persist (typed).
 */
const { getSchema, isKeyInSchema } = require('./configSchema');

function validatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Body must be a non-empty object'] };
  }

  const schema = getSchema();
  const errors = [];
  const coerced = {};

  for (const [key, raw] of Object.entries(body)) {
    if (!isKeyInSchema(key)) {
      errors.push(`Unknown key: ${key}`);
      continue;
    }

    const meta = schema[key];
    let value = raw;

    if (meta.type === 'number') {
      const n = Number(raw);
      if (Number.isNaN(n)) {
        errors.push(`${key}: must be a number`);
        continue;
      }
      value = n;
    } else if (meta.type === 'boolean') {
      if (typeof raw === 'boolean') value = raw;
      else if (raw === 'true' || raw === '1') value = true;
      else if (raw === 'false' || raw === '0' || raw === '') value = false;
      else {
        errors.push(`${key}: must be a boolean`);
        continue;
      }
    } else if (meta.type === 'string') {
      value = raw === null || raw === undefined ? '' : String(raw).trim();
    }

    if (meta.enum && !meta.enum.includes(value)) {
      errors.push(`${key}: must be one of [${meta.enum.join(', ')}]`);
      continue;
    }

    coerced[key] = value;
  }

  return {
    valid: errors.length === 0,
    errors: errors.length ? errors : undefined,
    coerced: Object.keys(coerced).length ? coerced : undefined
  };
}

module.exports = { validatePayload };
