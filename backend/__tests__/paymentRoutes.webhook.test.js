/**
 * Tests for SePay webhook handler in paymentRoutes.
 * Covers: valid callback, invalid signature, amount mismatch, idempotent duplicate.
 */

const express = require('express');
const request = require('supertest');

jest.mock('../models/Session');
jest.mock('../services/PaymentService');
jest.mock('../services/payments/SepayAdapter');
jest.mock('../lib/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
}));

const Session = require('../models/Session');
const PaymentService = require('../services/PaymentService');
const SepayAdapter = require('../services/payments/SepayAdapter');
const paymentRoutes = require('../routes/paymentRoutes');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/payments', paymentRoutes);
  return app;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('paymentRoutes /webhook (SePay)', () => {
  test('processes valid webhook and marks bill paid', async () => {
    const app = createApp();

    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.verifyWebhook.mockResolvedValue({
      success: true,
      session_id: 'SES-1',
      amount: 50000,
      transaction_id: 'TX-1',
      gateway_transaction_id: 'GATEWAY-1',
      gateway_status: 'PAID',
      gateway_response: { raw: true }
    });

    const mockSession = {
      session_id: 'SES-1',
      bill: { amount: 50000, status: 'unpaid' },
      save: jest.fn().mockResolvedValue(null)
    };

    Session.findOne = jest.fn().mockResolvedValue(mockSession);
    PaymentService.getBillAmount.mockReturnValue(50000);

    const res = await request(app)
      .post('/api/payments/webhook')
      .send({}) // body is normalized by adapter mock above
      .expect(200);

    expect(res.body).toMatchObject({ message: 'Webhook processed successfully' });
    expect(Session.findOne).toHaveBeenCalledWith({ session_id: 'SES-1' });
    expect(mockSession.bill.status).toBe('paid');
    expect(mockSession.bill.receipt).toMatchObject({
      provider: 'sepay',
      confirmed_via: 'webhook',
      gateway_transaction_id: 'GATEWAY-1',
      gateway_status: 'PAID'
    });
    expect(mockSession.save).toHaveBeenCalled();
  });

  test('returns 401 on invalid or missing X-Secret-Key (adapter throws auth error)', async () => {
    const app = createApp();

    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.verifyWebhook.mockImplementation(() => {
      throw new Error('Invalid X-Secret-Key');
    });

    const res = await request(app)
      .post('/api/payments/webhook')
      .send({ some: 'payload' })
      .expect(401);

    expect(res.body).toMatchObject({
      message: 'Invalid or missing webhook authentication'
    });
    expect(Session.findOne).not.toHaveBeenCalled();
  });

  test('returns 400 on other adapter errors (e.g. invalid payload) and does not touch session', async () => {
    const app = createApp();

    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.verifyWebhook.mockImplementation(() => {
      throw new Error('Invalid payload structure');
    });

    const res = await request(app)
      .post('/api/payments/webhook')
      .send({ some: 'payload' })
      .expect(400);

    expect(res.body).toMatchObject({ message: 'Invalid payload structure' });
    expect(Session.findOne).not.toHaveBeenCalled();
  });

  test('returns 400 when amount does not match session bill', async () => {
    const app = createApp();

    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.verifyWebhook.mockResolvedValue({
      success: true,
      session_id: 'SES-2',
      amount: 60000,
      transaction_id: 'TX-2',
      gateway_transaction_id: 'GATEWAY-2',
      gateway_status: 'PAID',
      gateway_response: { raw: true }
    });

    const mockSession = {
      session_id: 'SES-2',
      bill: { amount: 50000, status: 'unpaid' },
      save: jest.fn().mockResolvedValue(null)
    };

    Session.findOne = jest.fn().mockResolvedValue(mockSession);
    PaymentService.getBillAmount.mockReturnValue(50000);

    const res = await request(app)
      .post('/api/payments/webhook')
      .send({})
      .expect(400);

    expect(res.body).toMatchObject({
      message: 'Webhook amount does not match session bill amount'
    });
    expect(mockSession.save).not.toHaveBeenCalled();
  });

  test('is idempotent when bill is already paid (duplicate webhook)', async () => {
    const app = createApp();

    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.verifyWebhook.mockResolvedValue({
      success: true,
      session_id: 'SES-3',
      amount: 50000,
      transaction_id: 'TX-3',
      gateway_transaction_id: 'GATEWAY-3',
      gateway_status: 'PAID',
      gateway_response: { raw: true }
    });

    const mockSession = {
      session_id: 'SES-3',
      bill: { amount: 50000, status: 'paid', receipt: { transaction_id: 'TX-3' } },
      save: jest.fn().mockResolvedValue(null)
    };

    Session.findOne = jest.fn().mockResolvedValue(mockSession);
    PaymentService.getBillAmount.mockReturnValue(50000);

    const res = await request(app)
      .post('/api/payments/webhook')
      .send({})
      .expect(200);

    expect(res.body).toMatchObject({ message: 'Webhook processed (no state change)' });
    expect(mockSession.save).not.toHaveBeenCalled();
  });
});

