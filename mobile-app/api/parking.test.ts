import type { Lot, Slot, Zone, MobileSessionDetail, MobileSessionSummary } from './parking';
import {
  clearSessionsCache,
  computeZoneAvailability,
  getLotAvailabilityLabel,
  getLotZones,
  getLots,
  groupZonesByFloor,
  isSlotAvailable,
  loadCachedLotZones,
  loadCachedLots,
  loadCachedSessions,
  persistLotZonesCache,
  persistLotsCache,
  persistSessionsCache,
} from './parking';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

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
      clear: jest.fn(() => {
        store.clear();
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('./auth', () => ({
  authorizedFetch: jest.fn(),
}));

const SecureStore = require('expo-secure-store') as {
  getItemAsync: jest.Mock;
  setItemAsync: jest.Mock;
};
const { authorizedFetch } = require('./auth') as { authorizedFetch: jest.Mock };

const mockedGetItemAsync = SecureStore.getItemAsync;
const mockedSetItemAsync = SecureStore.setItemAsync;

const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
  getItem: jest.Mock;
  setItem: jest.Mock;
  removeItem: jest.Mock;
  clear: jest.Mock;
};
const mockedAuthorizedFetch = authorizedFetch;

describe('parking api helpers', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getLotAvailabilityLabel', () => {
    const baseLot: Lot = {
      lot_id: 'LOT1',
      lotName: 'Main Lot',
      address: 'Somewhere',
      capacity: 10,
      ongoing_count: 0,
      status: 'active',
    };

    it('returns Unknown when capacity is zero or negative', () => {
      const zero = getLotAvailabilityLabel({ ...baseLot, capacity: 0 });
      const negative = getLotAvailabilityLabel({ ...baseLot, capacity: -1 });
      expect(zero.level).toBe('unknown');
      expect(negative.level).toBe('unknown');
    });

    it('uses slot-based occupiedRatioOverride when provided', () => {
      const label = getLotAvailabilityLabel(baseLot, 0.9);
      expect(label.level).toBe('high');
      expect(label.label).toBe('Almost full');
      expect(label.ratio).toBeCloseTo(0.9);
    });

    it('falls back to session ratio when override is null', () => {
      const lot: Lot = { ...baseLot, capacity: 4, ongoing_count: 1 };
      const label = getLotAvailabilityLabel(lot, null);
      expect(label.level).toBe('low');
      expect(label.label).toBe('Many free');
      expect(label.ratio).toBeCloseTo(0.25);
    });

    it('categorises ratios into correct buckets', () => {
      const ratios: Array<[number, string, string]> = [
        [0, 'low', 'Empty'],
        [0.3, 'low', 'Many free'],
        [0.6, 'medium', 'Filling up'],
        [0.9, 'high', 'Almost full'],
        [1, 'full', 'Full'],
      ];

      for (const [ratio, level, labelText] of ratios) {
        const label = getLotAvailabilityLabel(baseLot, ratio);
        expect(label.level).toBe(level);
        expect(label.label).toBe(labelText);
      }
    });
  });

  describe('isSlotAvailable', () => {
    const baseSlot: Slot = {
      slotNumber: '1',
      position: { row: 1, column: 1 },
    };

    it('returns false when slot is explicitly occupied', () => {
      expect(isSlotAvailable({ ...baseSlot, isOccupied: true })).toBe(false);
    });

    it('treats undefined status as available', () => {
      expect(isSlotAvailable({ ...baseSlot, isOccupied: false, status: undefined })).toBe(true);
    });

    it('returns true for available status', () => {
      expect(isSlotAvailable({ ...baseSlot, status: 'available' })).toBe(true);
    });

    it('handles reserved without reserved_until as available', () => {
      expect(isSlotAvailable({ ...baseSlot, status: 'reserved' })).toBe(true);
    });

    it('treats reserved with future reserved_until as unavailable', () => {
      const future = new Date(Date.now() + 60_000).toISOString();
      expect(isSlotAvailable({ ...baseSlot, status: 'reserved', reserved_until: future })).toBe(
        false,
      );
    });

    it('treats reserved with past reserved_until as available', () => {
      const past = new Date(Date.now() - 60_000).toISOString();
      expect(isSlotAvailable({ ...baseSlot, status: 'reserved', reserved_until: past })).toBe(true);
    });
  });

  describe('computeZoneAvailability & groupZonesByFloor', () => {
    it('computes total and available slots for a zone', () => {
      const zone: Zone = {
        zoneName: 'Zone A',
        floor: 1,
        totalSpace: 0,
        mapLayout: {
          row: 1,
          column: 3,
          slots: [
            {
              slotNumber: '1',
              status: 'available',
              isOccupied: false,
              position: { row: 1, column: 1 },
            },
            {
              slotNumber: '2',
              status: 'unavailable',
              isOccupied: true,
              position: { row: 1, column: 2 },
            },
          ],
        },
      };

      const result = computeZoneAvailability(zone);
      expect(result.totalSlots).toBe(2);
      expect(result.availableSlots).toBe(1);
    });

    it('groups zones by floor and sorts floors ascending', () => {
      const zones: Zone[] = [
        { zoneName: 'Z1', floor: 2, totalSpace: 0 },
        { zoneName: 'Z2', floor: 1, totalSpace: 0 },
        { zoneName: 'Z3', floor: 1, totalSpace: 0 },
      ];

      const grouped = groupZonesByFloor(zones);
      expect(grouped.map((g) => g.floor)).toEqual([1, 2]);
      const floor1Names = grouped[0].zones.map((z) => z.zone.zoneName);
      expect(floor1Names.sort()).toEqual(['Z2', 'Z3']);
    });
  });

  describe('AsyncStorage-backed caching helpers', () => {
    it('persists and loads lot cache', async () => {
      const lots: Lot[] = [
        {
          lot_id: 'L1',
          lotName: 'Lot 1',
          address: 'A',
          capacity: 10,
          ongoing_count: 0,
          status: 'active',
        },
      ];

      await persistLotsCache(lots);
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
      const [key, value] = AsyncStorage.setItem.mock.calls[0];
      expect(key).toBe('parking_lots_cache_v1');
      const parsed = JSON.parse(value);
      expect(parsed.data).toEqual(lots);
      expect(typeof parsed.updatedAt).toBe('string');

      const cached = await loadCachedLots();
      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual(lots);
    });

    it('returns null when lot cache is missing or invalid', async () => {
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      const missing = await loadCachedLots();
      expect(missing).toBeNull();

      AsyncStorage.getItem.mockResolvedValueOnce('not-json');
      const invalid = await loadCachedLots();
      expect(invalid).toBeNull();
    });

    it('persists and loads per-lot zones cache', async () => {
      const zones: Zone[] = [{ zoneName: 'Z1', floor: 1, totalSpace: 0 }];

      await persistLotZonesCache('L1', zones);
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
      const [key, value] = AsyncStorage.setItem.mock.calls[0];
      expect(key).toBe('parking_lot_zones_cache_v1_L1');
      const parsed = JSON.parse(value);
      expect(parsed.data).toEqual(zones);

      const cached = await loadCachedLotZones('L1');
      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual(zones);
    });
  });

  describe('sessions cache (offline)', () => {
    const sessionsPayload = {
      data: [
        {
          id: 'S1',
          lotId: 'L1',
          lotName: 'Lot 1',
          vehiclePlate: 'ABC',
          startTime: new Date().toISOString(),
          endTime: null,
          status: 'complete' as const,
          billStatus: 'paid' as const,
          totalAmount: 0,
          currency: 'VND',
          membershipCovered: true,
        },
      ],
      pagination: { current_page: 1, total_pages: 1, total_items: 1, items_per_page: 10 },
    };

    it('persists and loads sessions cache', async () => {
      await persistSessionsCache(sessionsPayload);
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'parking_sessions_cache_v1',
        expect.any(String)
      );
      const cached = await loadCachedSessions();
      expect(cached).not.toBeNull();
      expect(cached?.data.data).toEqual(sessionsPayload.data);
      expect(cached?.data.pagination).toEqual(sessionsPayload.pagination);
    });

    it('returns null when sessions cache is missing or invalid', async () => {
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      const missing = await loadCachedSessions();
      expect(missing).toBeNull();

      AsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify({ data: null }));
      const invalid = await loadCachedSessions();
      expect(invalid).toBeNull();
    });

    it('clearSessionsCache removes sessions cache key', async () => {
      await persistSessionsCache(sessionsPayload);
      await clearSessionsCache();
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('parking_sessions_cache_v1');
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      const cached = await loadCachedSessions();
      expect(cached).toBeNull();
    });
  });

  describe('network helpers', () => {
    it('getLots calls authorizedFetch and returns data', async () => {
      const lots: Lot[] = [
        {
          lot_id: 'L1',
          lotName: 'Lot 1',
          address: 'A',
          capacity: 10,
          ongoing_count: 0,
          status: 'active',
        },
      ];
      mockedAuthorizedFetch.mockResolvedValueOnce({
        message: 'ok',
        data: lots,
        pagination: {
          current_page: 1,
          total_pages: 1,
          total_items: 1,
          items_per_page: 10,
        },
      });

      const result = await getLots();
      expect(mockedAuthorizedFetch).toHaveBeenCalledWith('/api/lots?status=active&limit=50', {
        method: 'GET',
      });
      expect(result).toEqual(lots);
    });

    it('getLotZones calls authorizedFetch and returns data', async () => {
      const zones: Zone[] = [{ zoneName: 'Z1', floor: 1, totalSpace: 0 }];
      mockedAuthorizedFetch.mockResolvedValueOnce({
        message: 'ok',
        data: zones,
      });

      const result = await getLotZones('L1');
      expect(mockedAuthorizedFetch).toHaveBeenCalledWith('/api/lots/L1/zones', {
        method: 'GET',
      });
      expect(result).toEqual(zones);
    });

    it('getLots and getLotZones handle missing data arrays gracefully', async () => {
      mockedAuthorizedFetch
        .mockResolvedValueOnce({ message: 'ok' })
        .mockResolvedValueOnce({ message: 'ok' });

      const lotsResult = await getLots();
      const zonesResult = await getLotZones('L1');
      expect(lotsResult).toEqual([]);
      expect(zonesResult).toEqual([]);
    });

    it('getUserSessions builds query string and returns response', async () => {
      const sessions: MobileSessionSummary[] = [
        {
          id: 'SES1',
          lotId: 'LOT1',
          lotName: 'Lot 1',
          vehiclePlate: '12A-34567',
          startTime: new Date().toISOString(),
          endTime: null,
          status: 'complete',
          billStatus: 'paid',
          totalAmount: 0,
          currency: 'VND',
          membershipCovered: true,
        },
      ];
      mockedAuthorizedFetch.mockResolvedValueOnce({
        message: 'ok',
        data: sessions,
        pagination: {
          current_page: 1,
          total_pages: 1,
          total_items: 1,
          items_per_page: 10,
        },
      });

      const { getUserSessions } = await import('./parking');
      const res = await getUserSessions({ status: 'complete', page: 1, limit: 10 });
      expect(mockedAuthorizedFetch).toHaveBeenCalledWith('/api/sessions?status=complete&page=1&limit=10', {
        method: 'GET',
      });
      expect(res.data).toEqual(sessions);
    });

    it('getSessionById calls authorizedFetch and returns detail', async () => {
      const detail: MobileSessionDetail = {
        id: 'SES1',
        lotId: 'LOT1',
        lotName: 'Lot 1',
        vehiclePlate: '12A-34567',
        startTime: new Date().toISOString(),
        endTime: null,
        status: 'complete',
        billStatus: 'paid',
        totalAmount: 0,
        currency: 'VND',
        membershipCovered: true,
        durationMinutes: 60,
        rateLabel: 'membership',
        receipt: {
          amount: 0,
          listPrice: 100000,
          discountAmount: 100000,
          method: 'membership',
          transactionId: 'TX1',
          createdAt: new Date().toISOString(),
        },
      };
      mockedAuthorizedFetch.mockResolvedValueOnce({
        message: 'ok',
        data: detail,
      });

      const { getSessionById } = await import('./parking');
      const res = await getSessionById('SES1');
      expect(mockedAuthorizedFetch).toHaveBeenCalledWith('/api/sessions/SES1', {
        method: 'GET',
      });
      expect(res).toEqual(detail);
    });
  });
});
