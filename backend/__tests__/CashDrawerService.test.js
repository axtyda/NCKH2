/**
 * Unit tests for CashDrawerService (cash drawer confirmation).
 * @see docs/ai/testing/feature-payment-api-for-session.md
 */

const CashDrawerService = require('../services/CashDrawerService');

describe('CashDrawerService', () => {
  describe('validateAndConfirm', () => {
    it('returns success and transaction_id when cash_drawer_confirmed is true', () => {
      const result = CashDrawerService.validateAndConfirm('cash', { cash_drawer_confirmed: true });

      expect(result.success).toBe(true);
      expect(result.transaction_id).toMatch(/^TXN-\d+$/);
    });

    it('includes confirmed_by when provided', () => {
      const result = CashDrawerService.validateAndConfirm('cash', {
        cash_drawer_confirmed: true,
        confirmed_by: 'operator-1'
      });

      expect(result.confirmed_by).toBe('operator-1');
    });

    it('throws when cash_drawer_confirmed is missing or not true', () => {
      expect(() => CashDrawerService.validateAndConfirm('cash', {})).toThrow(
        'Cash payment requires payment_data.cash_drawer_confirmed to be true'
      );
      expect(() => CashDrawerService.validateAndConfirm('cash', { cash_drawer_confirmed: false })).toThrow(
        'cash_drawer_confirmed'
      );
    });

    it('throws when method is not cash', () => {
      expect(() => CashDrawerService.validateAndConfirm('qr', { cash_drawer_confirmed: true })).toThrow(
        'Cash drawer validation only applies to method=cash'
      );
    });
  });

  describe('hasCashDrawerConfirmation', () => {
    it('returns true when cash_drawer_confirmed is true', () => {
      expect(CashDrawerService.hasCashDrawerConfirmation({ cash_drawer_confirmed: true })).toBe(true);
    });

    it('returns false when missing or false', () => {
      expect(CashDrawerService.hasCashDrawerConfirmation({})).toBe(false);
      expect(CashDrawerService.hasCashDrawerConfirmation({ cash_drawer_confirmed: false })).toBe(false);
    });
  });
});
