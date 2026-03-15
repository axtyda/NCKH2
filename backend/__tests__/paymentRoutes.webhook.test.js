/**
 * Tests for SePay webhook handler in paymentRoutes.
 * Covers: Session branch (valid, invalid signature, amount mismatch, idempotent);
 *         Payment (membership) branch (succeed→grant, fail→no grant, idempotent, out-of-order).
 */

const express = require('express');
const request = require('supertest');

jest.mock('../models/Session');
jest.mock('../models/Payment');
jest.mock('../models/User');
jest.mock('../models/Membership');
jest.mock('../models/Wallet');
jest.mock('../models/WalletPaymentMethod');
jest.mock('../services/PaymentService');
jest.mock('../services/payments/SepayAdapter');
jest.mock('../lib/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
}));

const Session = require('../models/Session');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Membership = require('../models/Membership');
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

    expect(res.body).toMatchObject({ message: 'Webhook processed successfully (session)' });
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

  describe('webhook branch for membership Payment', () => {
    beforeEach(() => {
      Session.findOne.mockResolvedValue(null);
    });

    test('returns 404 when reference is neither session nor payment', async () => {
      const app = createApp();
      SepayAdapter.isConfigured.mockReturnValue(true);
      SepayAdapter.verifyWebhook.mockResolvedValue({
        success: true,
        session_id: 'UNKNOWN-REF',
        amount: 100000,
        transaction_id: 'TX-M',
        gateway_transaction_id: 'GATEWAY-M',
        gateway_status: 'PAID',
        gateway_response: {}
      });
      Payment.findOne.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('X-Secret-Key', 'test-secret')
        .send({})
        .expect(404);

      expect(res.body).toMatchObject({ message: 'No session or payment found for webhook reference' });
    });

    test('marks payment failed and returns 400 when gateway reports failure', async () => {
      const app = createApp();
      SepayAdapter.isConfigured.mockReturnValue(true);
      SepayAdapter.verifyWebhook.mockResolvedValue({
        success: false,
        session_id: 'PAY-abc123',
        amount: 100000,
        transaction_id: 'TX-F',
        gateway_transaction_id: 'GATEWAY-F',
        gateway_status: 'FAILED',
        gateway_response: {}
      });

      const mockPayment = {
        payment_id: 'PAY-abc123',
        user_id: 'U1',
        membership_plan: 'MEM1',
        status: 'pending',
        save: jest.fn().mockResolvedValue(null)
      };
      Payment.findOne.mockResolvedValue(mockPayment);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('X-Secret-Key', 'test-secret')
        .send({})
        .expect(400);

      expect(res.body).toMatchObject({ message: 'Gateway reported payment failure (membership payment)' });
      expect(mockPayment.status).toBe('failed');
      expect(mockPayment.error_code).toBe('FAILED');
      expect(mockPayment.save).toHaveBeenCalled();
    });

    test('marks payment succeeded and grants membership (happy path)', async () => {
      const app = createApp();
      SepayAdapter.isConfigured.mockReturnValue(true);
      SepayAdapter.verifyWebhook.mockResolvedValue({
        success: true,
        session_id: 'PAY-happy1',
        amount: 200000,
        transaction_id: 'TX-H',
        gateway_transaction_id: 'GATEWAY-H',
        gateway_status: 'PAID',
        gateway_response: {}
      });

      const mockPayment = {
        payment_id: 'PAY-happy1',
        user_id: 'U1',
        membership_plan: 'MEM1',
        status: 'pending',
        save: jest.fn().mockResolvedValue(null),
        createdAt: new Date()
      };
      Payment.findOne.mockResolvedValue(mockPayment);

      const mockUser = {
        user_id: 'U1',
        membership_plan: { status: 'no' },
        save: jest.fn().mockResolvedValue(null)
      };
      User.findOne.mockResolvedValue(mockUser);

      const mockMembership = {
        _id: 'MEM1',
        stat: { duration: 1 }
      };
      Membership.findById.mockResolvedValue(mockMembership);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('X-Secret-Key', 'test-secret')
        .send({})
        .expect(200);

      expect(res.body).toMatchObject({ message: 'Webhook processed successfully (membership payment)' });
      expect(mockPayment.status).toBe('succeeded');
      expect(mockPayment.save).toHaveBeenCalled();
      expect(mockUser.membership_plan.status).toBe('yes');
      expect(mockUser.membership_plan.plan).toEqual('MEM1');
      expect(mockUser.save).toHaveBeenCalled();
    });

    test('is idempotent when payment is already in terminal state (succeeded)', async () => {
      const app = createApp();
      SepayAdapter.isConfigured.mockReturnValue(true);
      SepayAdapter.verifyWebhook.mockResolvedValue({
        success: true,
        session_id: 'PAY-done',
        amount: 150000,
        transaction_id: 'TX-D',
        gateway_transaction_id: 'GATEWAY-D',
        gateway_status: 'PAID',
        gateway_response: {}
      });

      const mockPayment = {
        payment_id: 'PAY-done',
        user_id: 'U1',
        membership_plan: 'MEM1',
        status: 'succeeded',
        save: jest.fn().mockResolvedValue(null)
      };
      Payment.findOne.mockResolvedValue(mockPayment);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('X-Secret-Key', 'test-secret')
        .send({})
        .expect(200);

      expect(res.body).toMatchObject({ message: 'Webhook processed (no state change for payment)' });
      expect(User.findOne).not.toHaveBeenCalled();
      expect(mockPayment.save).not.toHaveBeenCalled();
    });

    test('out-of-order: does not overwrite newer plan when older payment webhook arrives', async () => {
      const app = createApp();
      SepayAdapter.isConfigured.mockReturnValue(true);
      SepayAdapter.verifyWebhook.mockResolvedValue({
        success: true,
        session_id: 'PAY-old',
        amount: 100000,
        transaction_id: 'TX-OLD',
        gateway_transaction_id: 'GATEWAY-OLD',
        gateway_status: 'PAID',
        gateway_response: {}
      });

      const oldDate = new Date('2025-01-01T10:00:00Z');
      const newerStart = new Date('2025-01-15T12:00:00Z');
      const mockPayment = {
        payment_id: 'PAY-old',
        user_id: 'U1',
        membership_plan: 'MEM-PLAN-A',
        status: 'pending',
        save: jest.fn().mockResolvedValue(null),
        createdAt: oldDate
      };
      Payment.findOne.mockResolvedValue(mockPayment);

      const mockUser = {
        user_id: 'U1',
        membership_plan: {
          status: 'yes',
          plan: 'MEM-PLAN-B',
          start_date: newerStart,
          end_date: new Date('2025-02-15')
        },
        save: jest.fn().mockResolvedValue(null)
      };
      User.findOne.mockResolvedValue(mockUser);

      const mockMembership = {
        _id: 'MEM-PLAN-A',
        stat: { duration: 1 }
      };
      Membership.findById.mockResolvedValue(mockMembership);

      const res = await request(app)
        .post('/api/payments/webhook')
        .set('X-Secret-Key', 'test-secret')
        .send({})
        .expect(200);

      expect(res.body).toMatchObject({
        message: 'Webhook processed (membership not updated; newer plan already active)'
      });
      expect(mockPayment.status).toBe('succeeded');
      expect(mockPayment.save).toHaveBeenCalled();
      expect(mockUser.save).not.toHaveBeenCalled();
    });
  });
});

