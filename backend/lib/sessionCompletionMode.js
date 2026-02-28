/**
 * Session completion mode: who the driver interacts with at exit.
 * Delegates to config service (immediate key: session_completion_mode).
 * Kept for backward compatibility; callers should prefer configService.get('session_completion_mode').
 */
const configService = require('../services/configService');

const ALLOWED = ['operator', 'kiosk'];
const DEFAULT = 'operator';

/**
 * Returns the session completion mode: 'operator' | 'kiosk'.
 */
function getSessionCompletionMode() {
  const mode = configService.get('session_completion_mode');
  if (mode && ALLOWED.includes(mode)) return mode;
  return DEFAULT;
}

/** Reset cached mode (for tests only). Delegates to configService.__resetForTests. */
function __resetForTests() {
  configService.__resetForTests();
}

module.exports = {
  getSessionCompletionMode,
  ALLOWED_MODES: [...ALLOWED],
  DEFAULT_MODE: DEFAULT,
  __resetForTests
};
