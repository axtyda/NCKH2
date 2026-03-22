/**
 * Unit tests for SepayMembershipService.createMembershipPayment.
 * Covers: happy path, SePay not configured, membership not found, invalid wallet method, amount validation.
 */

jest.mock('../services/payments/SepayAdapter');
jest.mock('../models/Membership');
jest.mock('../models/WalletPaymentMethod');
jest.mock('../services/configService', () => ({ get: jest.fn() }));

const SepayAdapter = require('../services/payments/SepayAdapter');
const configService = require('../services/configService');
const Membership = require('../models/Membership');
const WalletPaymentMethod = require('../models/WalletPaymentMethod');

const mockPaymentInstance = {
  payment_id: 'PAY-test123',
  user_id: undefined,
  membership_plan: undefined,
  amount: undefined,
  currency: undefined,
  type: undefined,
  status: undefined,
  provider: undefined,
  save: jest.fn().mockResolvedValue(undefined)
};

const MockPayment = jest.fn().mockImplementation(function (doc) {
  Object.assign(this, mockPaymentInstance, doc);
  this.save = jest.fn().mockResolvedValue(undefined);
  return this;
});

jest.mock('../models/Payment', () => MockPayment);

const { createMembershipPayment } = require('../services/SepayMembershipService');

describe('SepayMembershipService.createMembershipPayment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    SepayAdapter.isConfigured.mockReturnValue(true);
    SepayAdapter.getCheckoutRedirectUrl.mockResolvedValue('https://sepay.example/checkout/xyz');
    configService.get.mockImplementation((key) => (key === 'membership_payment_method' ? 'qr' : undefined));

    Membership.findById.mockResolvedValue({
      _id: 'MEM1',
      name: 'Basic Plan',
      stat: { duration: 1 }
    });
  });

  test('creates Payment and returns checkout URL (happy path)', async () => {
    const result = await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 200000,
      currency: 'VND',
      type: 'one_time'
    });

    expect(MockPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'U1',
        membership_plan: 'MEM1',
        amount: 200000,
        currency: 'VND',
        type: 'one_time',
        status: 'pending',
        provider: 'sepay'
      })
    );
    expect(SepayAdapter.getCheckoutRedirectUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: expect.any(String),
        amount: 200000,
        method: 'qr',
        returnUrl: expect.stringMatching(/[?&]sepay_rt=[a-f0-9]{32}/),
        orderDescription: 'Membership: Basic Plan',
        customData: expect.objectContaining({
          payment_type: 'membership',
          membership_plan_id: 'MEM1'
        })
      })
    );
    expect(result.payment).toBeDefined();
    expect(result.payment_url).toBe('https://sepay.example/checkout/xyz');
  });

  test('persists mobile_deep_link_base when provided and allowed', async () => {
    await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 200000,
      currency: 'VND',
      type: 'one_time',
      mobileDeepLinkBase: 'exp://10.10.13.243:8081/--',
    });

    const instance = MockPayment.mock.results[0].value;
    expect(instance.mobile_deep_link_base).toBe('exp://10.10.13.243:8081/--');
    expect(instance.sepay_return_token).toMatch(/^[a-f0-9]{32}$/);
  });

  test('throws when SePay is not configured', async () => {
    SepayAdapter.isConfigured.mockReturnValue(false);

    await expect(
      createMembershipPayment({
        userId: 'U1',
        membershipId: 'MEM1',
        amount: 100000,
        currency: 'VND'
      })
    ).rejects.toThrow('SePay gateway is not configured');

    expect(MockPayment).not.toHaveBeenCalled();
  });

  test('throws when amount is not greater than zero', async () => {
    await expect(
      createMembershipPayment({
        userId: 'U1',
        membershipId: 'MEM1',
        amount: 0,
        currency: 'VND'
      })
    ).rejects.toThrow('Amount must be greater than zero');

    await expect(
      createMembershipPayment({
        userId: 'U1',
        membershipId: 'MEM1',
        amount: -100,
        currency: 'VND'
      })
    ).rejects.toThrow('Amount must be greater than zero');

    expect(MockPayment).not.toHaveBeenCalled();
  });

  test('throws when membership does not exist', async () => {
    Membership.findById.mockResolvedValue(null);

    await expect(
      createMembershipPayment({
        userId: 'U1',
        membershipId: 'MEM-NONE',
        amount: 100000,
        currency: 'VND'
      })
    ).rejects.toThrow('Membership plan not found');

    expect(MockPayment).not.toHaveBeenCalled();
  });

  test('throws when walletPaymentMethodId is provided but method is not found', async () => {
    WalletPaymentMethod.findById.mockResolvedValue(null);

    await expect(
      createMembershipPayment({
        userId: 'U1',
        membershipId: 'MEM1',
        amount: 100000,
        currency: 'VND',
        walletPaymentMethodId: 'WPM-invalid'
      })
    ).rejects.toThrow('Wallet payment method not found');

    expect(MockPayment).not.toHaveBeenCalled();
  });

  test('accepts type "renewal" and passes it to Payment', async () => {
    await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 150000,
      currency: 'VND',
      type: 'renewal'
    });

    expect(MockPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'renewal'
      })
    );
  });

  test('passes save_payment_method and uses membership name in checkout description', async () => {
    await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 100000,
      currency: 'VND',
      savePaymentMethod: true
    });

    const paymentCall = MockPayment.mock.calls[0][0];
    expect(paymentCall.save_payment_method).toBe(true);
    expect(SepayAdapter.getCheckoutRedirectUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        orderDescription: 'Membership: Basic Plan'
      })
    );
  });

  test('uses membership_payment_method from config when set to a gateway method', async () => {
    configService.get.mockImplementation((key) => (key === 'membership_payment_method' ? 'card' : undefined));

    await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 100000,
      currency: 'VND'
    });

    expect(SepayAdapter.getCheckoutRedirectUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'card'
      })
    );
  });

  test('falls back to qr when config value is not a gateway method', async () => {
    configService.get.mockImplementation((key) => (key === 'membership_payment_method' ? 'cash' : undefined));

    await createMembershipPayment({
      userId: 'U1',
      membershipId: 'MEM1',
      amount: 100000,
      currency: 'VND'
    });

    expect(SepayAdapter.getCheckoutRedirectUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'qr'
      })
    );
  });
});
