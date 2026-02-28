/**
 * Integration tests: admin mutation creates a SystemLog entry via auditLog.record.
 * See docs/ai/testing/feature-system-log-audit.md.
 */
const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const connectDB = require('../mongodb');
const userRoutes = require('../routes/users');
const SystemLogRoute = require('../routes/SystemLogRoute');
const SystemLog = require('../models/SystemLog');
const User = require('../models/User');
const { authenticate, requireAdmin } = require('../middleware/auth');

function authAsAdmin(req, res, next) {
  req.user = { id: 'int-test-admin', role: 'admin' };
  req.ip = '127.0.0.1';
  next();
}

let app;

beforeAll(async () => {
  await connectDB();
  app = express();
  app.use(express.json());
  app.use('/users', authAsAdmin, requireAdmin, userRoutes);
  app.use('/SystemLog', authAsAdmin, requireAdmin, SystemLogRoute);
});

beforeEach(async () => {
  await SystemLog.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe('Audit log integration', () => {
  test('admin creates user → SystemLog entry exists with create, user, admin_id, ip, newValue without password', async () => {
    const createRes = await request(app)
      .post('/users')
      .send({
        profile: { full_name: 'Test User', phone: '123' },
        user_name: 'audit_test_user',
        password: 'secret123',
        guest_type: 'walkin',
      })
      .expect(201);

    expect(createRes.body).toHaveProperty('user_id');
    const userId = createRes.body.user_id;

    const logsRes = await request(app)
      .get('/SystemLog/getAllSystemLog')
      .query({ limit: 10 })
      .expect(200);

    expect(logsRes.body.data).toBeInstanceOf(Array);
    const createLog = logsRes.body.data.find(
      (log) =>
        log.action &&
        log.action.type === 'create' &&
        log.action.target === 'user' &&
        log.action.newValue &&
        (log.action.newValue.user_id === userId || log.action.newValue.user_name === 'audit_test_user')
    );
    expect(createLog).toBeDefined();
    expect(createLog.admin_id).toBe('int-test-admin');
    expect(createLog.ip).toBeTruthy();
    expect(['127.0.0.1', '::ffff:127.0.0.1']).toContain(createLog.ip);
    expect(createLog.action.oldValue).toBeNull();
    expect(createLog.action.newValue).toMatchObject({
      user_name: 'audit_test_user',
      guest_type: 'walkin',
    });
    expect(createLog.action.newValue).not.toHaveProperty('password');
  });

  test('admin updates user → SystemLog entry has type update, target user, oldValue and newValue', async () => {
    const user = await User.create({
      profile: { full_name: 'Original', phone: '1' },
      user_name: 'update_audit_user',
      password: 'hashed',
      guest_type: 'walkin',
    });
    const uid = user.user_id;

    await request(app)
      .put(`/users/${uid}`)
      .send({ user_name: 'updated_name', profile: { full_name: 'Updated' } })
      .expect(200);

    const logsRes = await request(app).get('/SystemLog/getAllSystemLog').query({ limit: 10 }).expect(200);
    const updateLog = logsRes.body.data.find(
      (log) => log.action && log.action.type === 'update' && log.action.target === 'user'
    );
    expect(updateLog).toBeDefined();
    expect(updateLog.admin_id).toBe('int-test-admin');
    expect(updateLog.action.oldValue).toBeDefined();
    expect(updateLog.action.newValue).toBeDefined();
    expect(updateLog.action.newValue.user_name).toBe('updated_name');
    expect(updateLog.action.oldValue).not.toHaveProperty('password');
    expect(updateLog.action.newValue).not.toHaveProperty('password');
  });

  test('admin deletes user → SystemLog entry has type delete, oldValue with identity, newValue null', async () => {
    const user = await User.create({
      profile: { full_name: 'To Delete', phone: '2' },
      user_name: 'delete_audit_user',
      password: 'secret',
      guest_type: 'walkin',
    });
    const uid = user.user_id;

    await request(app).delete(`/users/${uid}`).expect(200);

    const logsRes = await request(app).get('/SystemLog/getAllSystemLog').query({ limit: 10 }).expect(200);
    const deleteLog = logsRes.body.data.find(
      (log) => log.action && log.action.type === 'delete' && log.action.target === 'user'
    );
    expect(deleteLog).toBeDefined();
    expect(deleteLog.action.oldValue).toBeDefined();
    expect(deleteLog.action.newValue).toBeNull();
    expect(deleteLog.action.oldValue).not.toHaveProperty('password');
  });
});
