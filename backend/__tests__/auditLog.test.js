/**
 * Unit tests for auditLog.record, redactSensitive, getAdminId.
 * See docs/ai/testing/feature-system-log-audit.md.
 */
const SystemLog = require('../models/SystemLog');
const logger = require('../lib/logger');
const auditLog = require('../lib/auditLog');

jest.mock('../models/SystemLog');
jest.mock('../lib/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

describe('auditLog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('redactSensitive', () => {
    test('returns null for null or undefined', () => {
      expect(auditLog.redactSensitive(null)).toBeNull();
      expect(auditLog.redactSensitive(undefined)).toBeNull();
    });

    test('returns non-objects as-is', () => {
      expect(auditLog.redactSensitive('x')).toBe('x');
      expect(auditLog.redactSensitive(42)).toBe(42);
      expect(auditLog.redactSensitive([])).toEqual([]);
    });

    test('strips password and token (case-insensitive)', () => {
      const obj = { user_name: 'a', password: 'secret', token: 'jwt', PASSWORD: 'x' };
      const out = auditLog.redactSensitive(obj);
      expect(out).toEqual({ user_name: 'a' });
      expect(out).not.toHaveProperty('password');
      expect(out).not.toHaveProperty('token');
      expect(out).not.toHaveProperty('PASSWORD');
    });

    test('strips apiKey, secret, accessToken, refreshToken', () => {
      const obj = { name: 'n', apiKey: 'k', secret: 's', accessToken: 'a', refreshToken: 'r' };
      const out = auditLog.redactSensitive(obj);
      expect(out).toEqual({ name: 'n' });
    });

    test('keeps other keys', () => {
      const obj = { user_id: 'U1', user_name: 'Alice', profile: {} };
      expect(auditLog.redactSensitive(obj)).toEqual(obj);
    });
  });

  describe('getAdminId', () => {
    test('returns req.user.id when present', () => {
      expect(auditLog.getAdminId({ user: { id: 'admin-1' } })).toBe('admin-1');
    });

    test('falls back to admin_id then sub', () => {
      expect(auditLog.getAdminId({ user: { admin_id: 'a2' } })).toBe('a2');
      expect(auditLog.getAdminId({ user: { sub: 's1' } })).toBe('s1');
    });

    test('returns unknown when req or req.user missing', () => {
      expect(auditLog.getAdminId(null)).toBe('unknown');
      expect(auditLog.getAdminId(undefined)).toBe('unknown');
      expect(auditLog.getAdminId({})).toBe('unknown');
      expect(auditLog.getAdminId({ user: null })).toBe('unknown');
    });
  });

  describe('record', () => {
    test('creates SystemLog with admin_id, ip, action (success path)', async () => {
      SystemLog.create.mockResolvedValueOnce({});

      const req = { user: { id: 'admin-99' }, ip: '192.168.1.1', id: 'req-1' };
      await auditLog.record(req, 'create', 'user', null, { user_id: 'U1', user_name: 'x' });

      expect(SystemLog.create).toHaveBeenCalledTimes(1);
      const call = SystemLog.create.mock.calls[0][0];
      expect(call.admin_id).toBe('admin-99');
      expect(call.ip).toBe('192.168.1.1');
      expect(call.action).toEqual({
        type: 'create',
        target: 'user',
        oldValue: null,
        newValue: { user_id: 'U1', user_name: 'x' },
      });
    });

    test('redacts sensitive keys from oldValue and newValue', async () => {
      SystemLog.create.mockResolvedValueOnce({});

      await auditLog.record(
        { user: { id: 'a1' }, ip: '1.2.3.4' },
        'update',
        'user',
        { user_id: 'U1', password: 'old' },
        { user_id: 'U1', password: 'new', token: 't' }
      );

      const call = SystemLog.create.mock.calls[0][0];
      expect(call.action.oldValue).toEqual({ user_id: 'U1' });
      expect(call.action.newValue).toEqual({ user_id: 'U1' });
      expect(call.action.oldValue).not.toHaveProperty('password');
      expect(call.action.newValue).not.toHaveProperty('password');
      expect(call.action.newValue).not.toHaveProperty('token');
    });

    test('when SystemLog.create throws, record does not throw and logs error', async () => {
      SystemLog.create.mockRejectedValueOnce(new Error('DB unavailable'));

      const req = { user: { id: 'a1' }, ip: '1.2.3.4', id: 'r1' };
      await expect(auditLog.record(req, 'create', 'user', null, { x: 1 })).resolves.not.toThrow();

      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error).toHaveBeenCalledWith('Audit log write failed', expect.objectContaining({
        requestId: 'r1',
        type: 'create',
        target: 'user',
        admin_id: 'a1',
        error: 'DB unavailable',
      }));
    });

    test('uses ip from req when present', async () => {
      SystemLog.create.mockResolvedValueOnce({});
      await auditLog.record(
        { user: { id: 'a1' }, ip: '10.0.0.5' },
        'delete',
        'lot',
        { lot_id: 'L1' },
        null
      );
      expect(SystemLog.create.mock.calls[0][0].ip).toBe('10.0.0.5');
    });

    test('uses empty string for ip when req.ip missing', async () => {
      SystemLog.create.mockResolvedValueOnce({});
      await auditLog.record(
        { user: { id: 'a1' } },
        'create',
        'zone',
        null,
        {}
      );
      expect(SystemLog.create.mock.calls[0][0].ip).toBe('');
    });

    test('when req.user missing, uses admin_id unknown and logs warn', async () => {
      SystemLog.create.mockResolvedValueOnce({});
      await auditLog.record(
        { ip: '1.2.3.4', id: 'r2' },
        'create',
        'config',
        null,
        { key: 'v' }
      );
      expect(SystemLog.create.mock.calls[0][0].admin_id).toBe('unknown');
      expect(logger.warn).toHaveBeenCalledWith(
        'Audit record called without req.user; admin_id set to unknown',
        expect.objectContaining({ type: 'create', target: 'config' })
      );
    });
  });
});
