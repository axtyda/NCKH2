/**
 * Unit tests for sync engine: runSync respects offline and persists on success.
 */
import { getLots } from '@/api/parking';
import { getMembershipPlans, getCurrentUserWithMembership } from '@/api/memberships';
import { getUserProfile } from '@/api/user';

jest.mock('@/api/parking', () => ({
  getLots: jest.fn(),
  getUserSessions: jest.fn(),
  persistLotsCache: jest.fn(),
  persistSessionsCache: jest.fn(),
}));

jest.mock('@/api/memberships', () => ({
  getMembershipPlans: jest.fn(),
  getCurrentUserWithMembership: jest.fn(),
  persistMembershipPlansCache: jest.fn(),
  persistUserWithMembershipCache: jest.fn(),
}));

jest.mock('@/api/user', () => ({
  getUserProfile: jest.fn(),
  persistUserProfileCache: jest.fn(),
}));

jest.mock('./networkStatus', () => ({
  getNetworkStatus: jest.fn(),
}));

const { getNetworkStatus } = require('./networkStatus') as { getNetworkStatus: jest.Mock };
const parking = require('@/api/parking');
const memberships = require('@/api/memberships');
const user = require('@/api/user');

describe('syncEngine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getNetworkStatus.mockResolvedValue({ isOnline: true });
    (getLots as jest.Mock).mockResolvedValue([]);
    parking.getUserSessions.mockResolvedValue({ data: [], pagination: { current_page: 1, total_pages: 1, total_items: 0, items_per_page: 10 } });
    (getUserProfile as jest.Mock).mockResolvedValue({ user_id: 'U1' });
    (getMembershipPlans as jest.Mock).mockResolvedValue([]);
    (getCurrentUserWithMembership as jest.Mock).mockResolvedValue({ user_id: 'U1' });
  });

  describe('runSync', () => {
    it('returns without syncing when offline', async () => {
      getNetworkStatus.mockResolvedValue({ isOnline: false });
      const { runSync } = await import('./syncEngine');
      const result = await runSync('U1');
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual({});
      expect(getLots).not.toHaveBeenCalled();
    });

    it('syncs lots when online', async () => {
      const { runSync } = await import('./syncEngine');
      await runSync(null);
      expect(getLots).toHaveBeenCalled();
      expect(parking.persistLotsCache).toHaveBeenCalledWith([]);
      expect(parking.getUserSessions).not.toHaveBeenCalled();
    });

    it('syncs all domains when online with userId', async () => {
      const { runSync } = await import('./syncEngine');
      await runSync('U1');
      expect(getLots).toHaveBeenCalled();
      expect(parking.getUserSessions).toHaveBeenCalledWith({
        status: 'complete',
        page: 1,
        limit: 10,
      });
      expect(getUserProfile).toHaveBeenCalledWith('U1');
      expect(getMembershipPlans).toHaveBeenCalled();
      expect(getCurrentUserWithMembership).toHaveBeenCalledWith('U1');
      expect(parking.persistLotsCache).toHaveBeenCalled();
      expect(parking.persistSessionsCache).toHaveBeenCalled();
      expect(user.persistUserProfileCache).toHaveBeenCalled();
      expect(memberships.persistMembershipPlansCache).toHaveBeenCalled();
      expect(memberships.persistUserWithMembershipCache).toHaveBeenCalled();
    });

    it('reports per-domain errors and still returns ok: false', async () => {
      (getLots as jest.Mock).mockRejectedValue(new Error('Lots failed'));
      (getUserProfile as jest.Mock).mockResolvedValue({ user_id: 'U1' });
      const { runSync } = await import('./syncEngine');
      const result = await runSync('U1');
      expect(result.ok).toBe(false);
      expect(result.errors.lots).toBe('Lots failed');
      expect(user.persistUserProfileCache).toHaveBeenCalled();
    });
  });
});
