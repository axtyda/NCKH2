/**
 * Unit tests for session completion mode (SESSION_COMPLETION_MODE).
 * Tests resolve logic, default, and allowed values.
 */
const {
  getSessionCompletionMode,
  ALLOWED_MODES,
  DEFAULT_MODE,
  __resetForTests
} = require('../lib/sessionCompletionMode');

describe('sessionCompletionMode', () => {
  const origEnv = process.env.SESSION_COMPLETION_MODE;

  afterEach(() => {
    __resetForTests();
    if (origEnv !== undefined) process.env.SESSION_COMPLETION_MODE = origEnv;
    else delete process.env.SESSION_COMPLETION_MODE;
  });

  test('ALLOWED_MODES is [operator, kiosk]', () => {
    expect(ALLOWED_MODES).toEqual(['operator', 'kiosk']);
  });

  test('DEFAULT_MODE is operator', () => {
    expect(DEFAULT_MODE).toBe('operator');
  });

  test('returns operator when SESSION_COMPLETION_MODE=operator', () => {
    process.env.SESSION_COMPLETION_MODE = 'operator';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('operator');
  });

  test('returns kiosk when SESSION_COMPLETION_MODE=kiosk', () => {
    process.env.SESSION_COMPLETION_MODE = 'kiosk';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('kiosk');
  });

  test('normalizes to lowercase (OPERATOR -> operator)', () => {
    process.env.SESSION_COMPLETION_MODE = 'OPERATOR';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('operator');
  });

  test('invalid value falls back to default operator', () => {
    process.env.SESSION_COMPLETION_MODE = 'invalid';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('operator');
  });

  test('missing env falls back to default operator', () => {
    delete process.env.SESSION_COMPLETION_MODE;
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('operator');
  });

  test('empty string falls back to default operator', () => {
    process.env.SESSION_COMPLETION_MODE = '';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('operator');
  });

  test('reads from config service (env fallback when not initialized)', () => {
    process.env.SESSION_COMPLETION_MODE = 'kiosk';
    __resetForTests();
    expect(getSessionCompletionMode()).toBe('kiosk');
    process.env.SESSION_COMPLETION_MODE = 'operator';
    expect(getSessionCompletionMode()).toBe('operator');
  });
});
