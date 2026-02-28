/**
 * Unit tests for config service (merge order, startup snapshot, immediate keys).
 */
const Config = require('../models/Config');
const configService = require('../services/configService');
const { getRestartRequiredKeys, getImmediateKeys } = require('../lib/configSchema');

jest.mock('../models/Config', () => ({
  findRuntimeDoc: jest.fn()
}));

describe('configService', () => {
  const origEnv = {};

  beforeAll(() => {
    // Snapshot env vars we'll mutate
    ['RATE_PER_HOUR', 'SESSION_COMPLETION_MODE', 'PORT', 'JWT_SECRET'].forEach(
      (k) => {
        origEnv[k] = process.env[k];
      }
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    configService.__resetForTests();
    // Restore env
    Object.entries(origEnv).forEach(([k, v]) => {
      if (v !== undefined) process.env[k] = v;
      else delete process.env[k];
    });
  });

  describe('init and merge order', () => {
    test('store overrides env: rate_per_hour from store wins', async () => {
      process.env.RATE_PER_HOUR = '12000';
      Config.findRuntimeDoc.mockResolvedValueOnce({ rate_per_hour: 5000 });

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(5000);
    });

    test('env overrides default when store missing key', async () => {
      process.env.RATE_PER_HOUR = '15000';
      Config.findRuntimeDoc.mockResolvedValueOnce({});

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(15000);
    });

    test('default used when store and env empty', async () => {
      delete process.env.RATE_PER_HOUR;
      Config.findRuntimeDoc.mockResolvedValueOnce({});

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(10000);
    });

    test('missing doc falls back to env', async () => {
      process.env.RATE_PER_HOUR = '20000';
      Config.findRuntimeDoc.mockResolvedValueOnce(null);

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(20000);
    });

    test('missing doc falls back to default when env empty', async () => {
      delete process.env.RATE_PER_HOUR;
      Config.findRuntimeDoc.mockResolvedValueOnce(null);

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(10000);
    });
  });

  describe('startup snapshot (restart/auth-reconfirm keys)', () => {
    test('restart_required keys come from startup snapshot', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        port: 3001,
        node_env: 'production'
      });

      await configService.init();
      expect(configService.get('port')).toBe(3001);
      expect(configService.get('node_env')).toBe('production');
    });

    test('auth_reconfirm keys come from startup snapshot', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        jwt_secret: 'secret-from-store'
      });

      await configService.init();
      expect(configService.get('jwt_secret')).toBe('secret-from-store');
    });

    test('startup snapshot used for all restart/auth keys', async () => {
      const restartKeys = getRestartRequiredKeys();
      const doc = {};
      restartKeys.forEach((k, i) => {
        if (k === 'port') doc[k] = 3999;
        else if (k === 'node_env') doc[k] = 'test';
        else doc[k] = `val-${i}`;
      });
      Config.findRuntimeDoc.mockResolvedValueOnce(doc);

      await configService.init();
      expect(configService.get('port')).toBe(3999);
      expect(configService.get('node_env')).toBe('test');
    });
  });

  describe('immediate keys from store', () => {
    test('immediate keys read from store at init', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        session_completion_mode: 'kiosk',
        rate_per_hour: 25000
      });

      await configService.init();
      expect(configService.get('session_completion_mode')).toBe('kiosk');
      expect(configService.get('rate_per_hour')).toBe(25000);
    });

    test('immediate keys fall back to env when store empty', async () => {
      process.env.SESSION_COMPLETION_MODE = 'kiosk';
      Config.findRuntimeDoc.mockResolvedValueOnce({});

      await configService.init();
      expect(configService.get('session_completion_mode')).toBe('kiosk');
    });
  });

  describe('getConfig', () => {
    test('returns full effective config with all keys', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        rate_per_hour: 8888,
        session_completion_mode: 'kiosk'
      });

      await configService.init();
      const cfg = configService.getConfig();
      expect(cfg.rate_per_hour).toBe(8888);
      expect(cfg.session_completion_mode).toBe('kiosk');
      expect(cfg.port).toBeDefined();
      expect(cfg.jwt_secret).toBeDefined();
      expect(Object.keys(cfg).length).toBeGreaterThan(10);
    });
  });

  describe('before init (fallback to env/default)', () => {
    test('get() uses env when not initialized', () => {
      process.env.RATE_PER_HOUR = '7777';
      expect(configService.get('rate_per_hour')).toBe(7777);
    });

    test('get() uses default when not initialized and env empty', () => {
      delete process.env.RATE_PER_HOUR;
      expect(configService.get('rate_per_hour')).toBe(10000);
    });

    test('get() returns undefined for unknown key', () => {
      expect(configService.get('unknown_key')).toBeUndefined();
    });
  });

  describe('type coercion', () => {
    test('boolean: mqtt_enabled coerced from string', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        mqtt_enabled: 'true'
      });

      await configService.init();
      expect(configService.get('mqtt_enabled')).toBe(true);
    });

    test('number: rate_per_hour coerced from string', async () => {
      Config.findRuntimeDoc.mockResolvedValueOnce({
        rate_per_hour: '9999'
      });

      await configService.init();
      expect(configService.get('rate_per_hour')).toBe(9999);
    });
  });
});
