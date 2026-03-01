/**
 * Unit tests for PaymentService (initiate gateway, confirm cash).
 * @see docs/ai/testing/feature-payment-api-for-session.md
 */

const mockValidateAndConfirm = jest.fn();

jest.mock('../services/CashDrawerService', () => ({
  validateAndConfirm: (...args) => mockValidateAndConfirm(...args)
}));

const PaymentService = require('../services/PaymentService');

describe('PaymentService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('initiate', () => {
    it('throws when method is invalid', async () => {
      const session = { session_id: 's', bill: { amount: 100 } };
      await expect(PaymentService.initiate(session, 'invalid', {})).rejects.toThrow('Invalid or missing payment method');
      await expect(PaymentService.initiate(session, '', {})).rejects.toThrow('Invalid or missing payment method');
    });

    it('throws when method is not gateway (e.g. cash)', async () => {
      const session = { session_id: 's', bill: { amount: 100 } };
      await expect(PaymentService.initiate(session, 'cash', {})).rejects.toThrow('Initiate only applies to gateway methods');
    });

    it('throws when session bill amount is zero or negative', async () => {
      const session = { session_id: 's', bill: { amount: 0 } };
      await expect(PaymentService.initiate(session, 'qr', {})).rejects.toThrow('Session bill amount must be greater than zero to initiate payment');

      session.bill.amount = -1;
      await expect(PaymentService.initiate(session, 'qr', {})).rejects.toThrow('Session bill amount must be greater than zero to initiate payment');
    });

    it('throws when session has no session_id', async () => {
      const session = { bill: { amount: 100 } };
      await expect(PaymentService.initiate(session, 'qr', {})).rejects.toThrow('Session has no session_id');
    });

    it('throws when gateway is not configured even for valid gateway method and session', async () => {
      const session = {
        session_id: 'sess-123',
        bill: { amount: 50000 }
      };

      await expect(PaymentService.initiate(session, 'qr', {})).rejects.toThrow('SePay gateway is not configured');
    });
  });

  describe('confirmCash', () => {
    it('returns success and transaction_id when cash_drawer_confirmed is true', () => {
      mockValidateAndConfirm.mockReturnValue({
        success: true,
        transaction_id: 'TXN-123',
        confirmed_by: 'op-1'
      });

      const session = { session_id: 's', bill: {} };
      const result = PaymentService.confirmCash(session, 'cash', { cash_drawer_confirmed: true, confirmed_by: 'op-1' });

      expect(mockValidateAndConfirm).toHaveBeenCalledWith('cash', { cash_drawer_confirmed: true, confirmed_by: 'op-1' });
      expect(result).toMatchObject({ success: true, transaction_id: 'TXN-123', confirmed_by: 'op-1' });
    });

    it('throws when method is not cash', () => {
      const session = { session_id: 's', bill: {} };
      expect(() => PaymentService.confirmCash(session, 'qr', { cash_drawer_confirmed: true })).toThrow(
        'Confirm cash only applies to method=cash'
      );
      expect(mockValidateAndConfirm).not.toHaveBeenCalled();
    });

    it('propagates error when CashDrawerService throws (e.g. missing cash_drawer_confirmed)', () => {
      mockValidateAndConfirm.mockImplementation(() => {
        throw new Error('Cash payment requires payment_data.cash_drawer_confirmed to be true');
      });

      const session = { session_id: 's', bill: {} };
      expect(() => PaymentService.confirmCash(session, 'cash', {})).toThrow('cash_drawer_confirmed');
    });
  });

  describe('getBillAmount', () => {
    it('returns number from session.bill.amount', () => {
      expect(PaymentService.getBillAmount({ bill: { amount: 100 } })).toBe(100);
      expect(PaymentService.getBillAmount({ bill: { amount: 0 } })).toBe(0);
    });

    it('returns 0 when bill or amount is missing', () => {
      expect(PaymentService.getBillAmount({})).toBe(0);
      expect(PaymentService.getBillAmount({ bill: {} })).toBe(0);
      expect(PaymentService.getBillAmount(null)).toBe(0);
    });

    it('coerces Decimal128-like (string) to number', () => {
      expect(PaymentService.getBillAmount({ bill: { amount: '75000' } })).toBe(75000);
    });
  });
});
