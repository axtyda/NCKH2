/**
 * Integration tests for GET /api/config and PATCH /api/config (admin-only, full config).
 * GET returns effective config with sensitive keys masked; PATCH updates store and returns effect metadata.
 * DB-backed tests: require MongoDB; verify PATCH persists and immediate-key change visible on GET.
 */
const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const connectDB = require('../mongodb');
const configRoutes = require('../routes/configRoutes');
const configService = require('../services/configService');
const { requireAdmin } = require('../middleware/auth');
const { getSensitiveKeys } = require('../lib/configSchema');

function authAsAdmin(req, res, next) {
  req.user = { id: 'test-admin', role: 'admin' };
  next();
}

function authAsUser(req, res, next) {
  req.user = { id: 'test-user', role: 'kiosk' };
  next();
}

describe('GET /api/config', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/config', authAsAdmin, requireAdmin, configRoutes);
  });

  test('returns 200 with full config when admin', async () => {
    const res = await request(app).get('/api/config').expect(200);
    expect(res.body).toHaveProperty('session_completion_mode');
    expect(res.body).toHaveProperty('rate_per_hour');
    expect(res.body).toHaveProperty('port');
    expect(['operator', 'kiosk']).toContain(res.body.session_completion_mode);
  });

  test('includes per-key effect metadata', async () => {
    const res = await request(app).get('/api/config').expect(200);
    expect(res.body).toHaveProperty('effects');
    expect(res.body.effects).toHaveProperty('rate_per_hour', 'immediate');
    expect(res.body.effects).toHaveProperty('port', 'restart_required');
    expect(res.body.effects).toHaveProperty('jwt_secret', 'auth_reconfirm_required');
  });

  test('masks sensitive keys', async () => {
    const res = await request(app).get('/api/config').expect(200);
    const sensitive = getSensitiveKeys();
    for (const key of sensitive) {
      expect(res.body).toHaveProperty(key);
      expect(res.body[key]).toBe('••••');
    }
  });

  test('returns 403 when not admin', async () => {
    const appUser = express();
    appUser.use(express.json());
    appUser.use('/api/config', authAsUser, requireAdmin, configRoutes);
    await request(appUser).get('/api/config').expect(403);
  });
});

describe('PATCH /api/config', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/config', authAsAdmin, requireAdmin, configRoutes);
  });

  test('returns 400 for invalid payload (unknown key)', async () => {
    const res = await request(app)
      .patch('/api/config')
      .send({ unknown_key: 1 })
      .expect(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toBeDefined();
  });

  test('returns 400 for invalid type', async () => {
    const res = await request(app)
      .patch('/api/config')
      .send({ rate_per_hour: 'not-a-number' })
      .expect(400);
    expect(res.body.success).toBe(false);
  });

  test('returns 403 when not admin', async () => {
    const appUser = express();
    appUser.use(express.json());
    appUser.use('/api/config', authAsUser, requireAdmin, configRoutes);
    await request(appUser)
      .patch('/api/config')
      .send({ session_completion_mode: 'kiosk' })
      .expect(403);
  });
});

describe('Config API with DB (integration)', () => {
  let app;

  beforeAll(async () => {
    await connectDB();
    await configService.init();
    app = express();
    app.use(express.json());
    app.use('/api/config', authAsAdmin, requireAdmin, configRoutes);
  });

  afterAll(async () => {
    configService.__resetForTests();
    await mongoose.connection.close();
  });

  test('PATCH immediate key updates store and next GET returns new value', async () => {
    const res = await request(app)
      .patch('/api/config')
      .send({ session_completion_mode: 'kiosk' })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.applied).toBe(true);

    const getRes = await request(app).get('/api/config').expect(200);
    expect(getRes.body.session_completion_mode).toBe('kiosk');
  });

  test('PATCH restart_required key returns requires_restart', async () => {
    const res = await request(app)
      .patch('/api/config')
      .send({ port: 3999 })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.requires_restart).toContain('port');
  });

  test('PATCH auth_reconfirm_required key returns requires_auth_reconfirm', async () => {
    const res = await request(app)
      .patch('/api/config')
      .send({ jwt_secret: 'new-secret-for-test' })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.requires_auth_reconfirm).toContain('jwt_secret');
  });
});
