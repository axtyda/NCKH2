/**
 * Pagination helpers with configurable max limit to prevent DoS from unbounded requests.
 * Set PAGINATION_MAX_LIMIT in .env (default 100).
 */

const DEFAULT_MAX = 100;
const MIN_LIMIT = 1;

function getMaxLimit() {
  const configService = require('../services/configService');
  const raw = configService.get('pagination_max_limit');
  if (raw == null || raw === '') return DEFAULT_MAX;
  const n = parseInt(raw, 10);
  return Number.isNaN(n) || n < MIN_LIMIT ? DEFAULT_MAX : n;
}

/**
 * Returns a safe limit value: clamped between 1 and PAGINATION_MAX_LIMIT.
 * @param {string|number} raw - Raw limit from query (e.g. req.query.limit)
 * @param {number} defaultLimit - Default when raw is missing/invalid (e.g. 10)
 * @returns {{ limit: number, maxLimit: number }}
 */
function parseLimit(raw, defaultLimit = 10) {
  const maxLimit = getMaxLimit();
  const parsed = parseInt(raw, 10);
  const value = Number.isNaN(parsed) || parsed < MIN_LIMIT ? defaultLimit : parsed;
  const limit = Math.min(maxLimit, value);
  return { limit, maxLimit };
}

/**
 * Returns a safe 1-based page number (minimum 1).
 * @param {string|number} raw - Raw page from query (e.g. req.query.page)
 * @param {number} defaultPage - Default when raw is missing/invalid (e.g. 1)
 * @returns {number}
 */
function parsePage(raw, defaultPage = 1) {
  const parsed = parseInt(raw, 10);
  const page = Number.isNaN(parsed) || parsed < 1 ? defaultPage : parsed;
  return Math.max(1, page);
}

module.exports = {
  getMaxLimit,
  parseLimit,
  parsePage,
  DEFAULT_MAX,
  MIN_LIMIT,
};
