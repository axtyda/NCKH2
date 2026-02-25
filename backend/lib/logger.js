/**
 * Structured logger: JSON output with timestamp, level, message, and optional context.
 * Use for searchable and traceable logs (e.g. requestId, method, path).
 */
function formatLog(level, message, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  };
  return JSON.stringify(entry);
}

function info(message, meta = {}) {
  console.log(formatLog('info', message, meta));
}

function error(message, meta = {}) {
  console.error(formatLog('error', message, meta));
}

function warn(message, meta = {}) {
  console.warn(formatLog('warn', message, meta));
}

module.exports = { info, error, warn, formatLog };
