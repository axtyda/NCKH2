/**
 * Append or replace a query param on an absolute URL (SePay success_url, etc.).
 * @param {string} urlString
 * @param {string} key
 * @param {string} value
 * @returns {string}
 */
function appendUrlQueryParam(urlString, key, value) {
  if (!urlString || !key || value == null || value === "") return urlString;
  try {
    const u = new URL(urlString);
    u.searchParams.set(key, String(value));
    return u.toString();
  } catch {
    return urlString;
  }
}

module.exports = { appendUrlQueryParam };
