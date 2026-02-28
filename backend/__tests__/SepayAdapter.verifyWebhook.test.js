/**
 * Unit tests for SepayAdapter.verifyWebhook — X-Secret-Key verification and payload mapping.
 * Per SePay IPN doc: developer.sepay.vn/en/cong-thanh-toan/IPN
 */
const SepayAdapter = require('../services/payments/SepayAdapter');

describe('SepayAdapter.verifyWebhook', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = {
      ...originalEnv,
      SEPAY_MERCHANT_ID: 'MERCHANT-1',
      SEPAY_SECRET_KEY: 'secret-key-123'
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('throws when X-Secret-Key header is missing', async () => {
    const payload = {
      notification_type: 'ORDER_PAID',
      order: { order_invoice_number: 'SES-1', order_status: 'CAPTURED' },
      transaction: { transaction_amount: '50000', transaction_status: 'APPROVED' }
    };
    const headers = {};

    await expect(
      SepayAdapter.verifyWebhook(payload, headers)
    ).rejects.toThrow('Missing or invalid X-Secret-Key header');
  });

  test('throws when X-Secret-Key does not match', async () => {
    const payload = {
      notification_type: 'ORDER_PAID',
      order: { order_invoice_number: 'SES-1', order_status: 'CAPTURED' },
      transaction: { transaction_amount: '50000', transaction_status: 'APPROVED' }
    };
    const headers = { 'x-secret-key': 'wrong-secret' };

    await expect(
      SepayAdapter.verifyWebhook(payload, headers)
    ).rejects.toThrow('Invalid X-Secret-Key');
  });

  test('succeeds when X-Secret-Key matches SEPAY_SECRET_KEY', async () => {
    const payload = {
      notification_type: 'ORDER_PAID',
      order: {
        order_invoice_number: 'SES-1',
        order_status: 'CAPTURED',
        order_amount: '50000.00'
      },
      transaction: {
        transaction_amount: '50000',
        transaction_status: 'APPROVED',
        transaction_id: 'TX-123'
      }
    };
    const headers = { 'x-secret-key': 'secret-key-123' };

    const result = await SepayAdapter.verifyWebhook(payload, headers);

    expect(result).toMatchObject({
      success: true,
      session_id: 'SES-1',
      amount: 50000,
      gateway_transaction_id: 'TX-123',
      gateway_status: 'APPROVED'
    });
  });

  test('succeeds when X-Secret-Key matches SEPAY_WEBHOOK_SECRET (override)', async () => {
    process.env.SEPAY_WEBHOOK_SECRET = 'webhook-only-secret';
    const SepayAdapterReload = require('../services/payments/SepayAdapter');

    const payload = {
      order: { order_invoice_number: 'SES-2', order_status: 'CAPTURED' },
      transaction: { transaction_amount: '30000', transaction_status: 'APPROVED' }
    };
    const headers = { 'x-secret-key': 'webhook-only-secret' };

    const result = await SepayAdapterReload.verifyWebhook(payload, headers);

    expect(result.success).toBe(true);
    expect(result.session_id).toBe('SES-2');
    expect(result.amount).toBe(30000);
  });

  test('uses constant-time comparison (timingSafeEqual) — different length same prefix does not pass', async () => {
    const payload = {
      order: { order_invoice_number: 'SES-1', order_status: 'CAPTURED' },
      transaction: { transaction_amount: '50000', transaction_status: 'APPROVED' }
    };
    const headers = { 'x-secret-key': 'secret-key-1234' }; // extra char

    await expect(
      SepayAdapter.verifyWebhook(payload, headers)
    ).rejects.toThrow('Invalid X-Secret-Key');
  });
});
