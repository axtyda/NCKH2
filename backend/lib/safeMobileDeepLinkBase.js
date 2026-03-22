/**
 * Validate client-supplied deep-link base for /sepay/result redirects.
 * Restricts schemes to avoid open redirects (no https/http/javascript).
 *
 * Expo Linking.createURL (SDK 54+) emits exp:/host/... (one slash after "exp:").
 * Browsers and MOBILE_APP examples often use exp:// — normalize to two slashes.
 */

const MAX_LEN = 512;

/**
 * @param {string|null|undefined} value
 * @returns {string|null}
 */
function normalizeMobileDeepLinkBase(value) {
  if (value == null) return null;
  let s = String(value).trim();
  if (!s) return null;
  // Expo createURL: "exp:/192.168.1.1:8081/--" → "exp://192.168.1.1:8081/--"
  s = s.replace(/^exp:\/(?!\/)/i, "exp://");
  s = s.replace(/^exps:\/(?!\/)/i, "exps://");
  s = s.replace(/^mobileapp:\/(?!\/)/i, "mobileapp://");
  // Trim trailing path slashes only — do not strip the "//" after the scheme (e.g. mobileapp://).
  const sep = "://";
  const i = s.indexOf(sep);
  if (i !== -1) {
    const rest = s.slice(i + sep.length).replace(/\/+$/, "");
    s = s.slice(0, i + sep.length) + rest;
  }
  return s;
}

function isAllowedMobileDeepLinkBase(value) {
  const s = normalizeMobileDeepLinkBase(value);
  if (s == null) return false;
  if (s.length < 10 || s.length > MAX_LEN) return false;
  if (/[\s<>"]/.test(s)) return false;
  const lower = s.toLowerCase();
  return (
    lower.startsWith("exp://") ||
    lower.startsWith("exps://") ||
    lower.startsWith("mobileapp://")
  );
}

module.exports = {
  normalizeMobileDeepLinkBase,
  isAllowedMobileDeepLinkBase,
  MAX_MOBILE_DEEP_LINK_BASE_LEN: MAX_LEN,
};
