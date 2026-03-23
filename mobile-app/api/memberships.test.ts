/**
 * Unit tests for membership API client.
 * Covers: initiateSepayMembershipPurchase, getMembershipPlans, getCurrentUserWithMembership, cache helpers.
 */

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      setItem: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      removeItem: jest.fn((key: string) => {
        store.delete(key);
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('./auth', () => ({
  authorizedFetch: jest.fn(),
  API_BASE_URL: 'https://api.example.com',
}));

const { authorizedFetch } = require('./auth') as { authorizedFetch: jest.Mock };
const {
  clearUserWithMembershipCache,
  getCurrentUserWithMembership,
  getMembershipPlans,
  initiateSepayMembershipPurchase,
  loadCachedMembershipPlans,
  loadCachedUserWithMembership,
  persistMembershipPlansCache,
  persistUserWithMembershipCache,
  verifySepayMembershipPayment,
} = require('./memberships');

describe('memberships api', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initiateSepayMembershipPurchase', () => {
    it('calls correct endpoint and returns payment_url and metadata on success', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          payment_id: 'PAY-abc',
          payment_url: 'https://sepay.example/checkout/xyz',
          provider: 'sepay',
          amount: 200000,
          currency: 'VND',
        },
      });

      const result = await initiateSepayMembershipPurchase('MEM1');

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/api/memberships/MEM1/purchase-sepay',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ save_payment_method: false }),
        })
      );
      expect(result).toEqual({
        payment_id: 'PAY-abc',
        payment_url: 'https://sepay.example/checkout/xyz',
        provider: 'sepay',
        amount: 200000,
        currency: 'VND',
      });
    });

    it('sends save_payment_method true when options.savePaymentMethod is true', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          payment_id: 'PAY-x',
          payment_url: 'https://sepay.example/pay',
          provider: 'sepay',
          amount: 100000,
          currency: 'VND',
        },
      });

      await initiateSepayMembershipPurchase('MEM2', { savePaymentMethod: true });

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/api/memberships/MEM2/purchase-sepay',
        expect.objectContaining({
          body: JSON.stringify({ save_payment_method: true }),
        })
      );
    });

    it('sends mobile_deep_link_base when options.mobileDeepLinkBase is set', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          payment_id: 'PAY-z',
          payment_url: 'https://sepay.example/pay',
          provider: 'sepay',
          amount: 100000,
          currency: 'VND',
        },
      });

      await initiateSepayMembershipPurchase('MEM3', {
        savePaymentMethod: false,
        mobileDeepLinkBase: 'exp://10.0.0.1:8081/--',
      });

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/api/memberships/MEM3/purchase-sepay',
        expect.objectContaining({
          body: JSON.stringify({
            save_payment_method: false,
            mobile_deep_link_base: 'exp://10.0.0.1:8081/--',
          }),
        })
      );
    });

    it('throws when backend returns success: false', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: false,
        message: 'Invalid plan',
      });

      await expect(
        initiateSepayMembershipPurchase('MEM-invalid')
      ).rejects.toThrow('Invalid plan');
    });

    it('throws when backend returns success: true but missing data', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: null,
      });

      await expect(
        initiateSepayMembershipPurchase('MEM1')
      ).rejects.toThrow(/Failed to initiate membership payment/);
    });

    it('rewrites localhost payment_url to use API base host and preserves path', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          payment_id: 'PAY-y',
          payment_url: 'http://localhost:3000/api/payments/sepay/checkout/PAY-y',
          provider: 'sepay',
          amount: 150000,
          currency: 'VND',
        },
      });

      const result = await initiateSepayMembershipPurchase('MEM1');

      expect(result.payment_url).toContain('/api/payments/sepay/checkout/PAY-y');
      expect(result.payment_url).not.toContain('localhost');
    });
  });

  describe('getMembershipPlans', () => {
    it('returns data array from GET /api/memberships', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        data: [
          { _id: 'M1', membership_id: 'mem-1', name: 'Basic', stat: { duration: 1, price: 100000 } },
        ],
      });

      const plans = await getMembershipPlans();

      expect(authorizedFetch).toHaveBeenCalledWith('/api/memberships', { method: 'GET' });
      expect(plans).toHaveLength(1);
      expect(plans[0].name).toBe('Basic');
    });

    it('returns empty array when data is missing', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({});

      const plans = await getMembershipPlans();

      expect(plans).toEqual([]);
    });
  });

  describe('getCurrentUserWithMembership', () => {
    it('calls GET /users/:userId and returns user', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        user_id: 'U1',
        membership_plan: { status: 'yes', plan: 'MEM1' },
      });

      const user = await getCurrentUserWithMembership('U1');

      expect(authorizedFetch).toHaveBeenCalledWith('/users/U1', { method: 'GET' });
      expect(user.user_id).toBe('U1');
      expect((user as any).membership_plan?.status).toBe('yes');
    });
  });

  describe('verifySepayMembershipPayment', () => {
    it('returns normalized verification payload', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: true,
        data: {
          transactionRef: 'PAY-abc',
          paymentStatus: 'success',
          membershipStatus: 'active',
          activatedAt: '2026-01-01T00:00:00.000Z',
          message: 'Membership activated successfully',
        },
      });

      const result = await verifySepayMembershipPayment('PAY-abc');

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/api/memberships/payments/PAY-abc/verify-sepay',
        expect.objectContaining({ method: 'POST' })
      );
      expect(result.paymentStatus).toBe('success');
      expect(result.membershipStatus).toBe('active');
    });

    it('throws on unsuccessful verify response', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        success: false,
        message: 'Payment not found',
      });

      await expect(verifySepayMembershipPayment('PAY-missing')).rejects.toThrow('Payment not found');
    });
  });

  describe('membership cache (offline)', () => {
    it('persists and loads membership plans cache', async () => {
      const plans = [
        { _id: 'M1', membership_id: 'mem-1', name: 'Basic', stat: { duration: 1, price: 100000 } },
      ];
      await persistMembershipPlansCache(plans);
      const cached = await loadCachedMembershipPlans();
      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual(plans);
      expect(typeof cached?.updatedAt).toBe('string');
    });

    it('returns null when membership plans cache is missing or invalid', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      expect(await loadCachedMembershipPlans()).toBeNull();
      AsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify({ data: 'not-array' }));
      expect(await loadCachedMembershipPlans()).toBeNull();
    });

    it('persists and loads user-with-membership cache', async () => {
      const userData = { user_id: 'U1', membership_plan: { status: 'yes', plan: 'MEM1' } };
      await persistUserWithMembershipCache('U1', userData);
      const cached = await loadCachedUserWithMembership('U1');
      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual(userData);
    });

    it('clearUserWithMembershipCache removes cache for userId', async () => {
      await persistUserWithMembershipCache('U1', { user_id: 'U1' });
      await clearUserWithMembershipCache('U1');
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('user_membership_cache_v1_U1');
    });
  });
});
