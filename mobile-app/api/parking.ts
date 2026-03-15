import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { authorizedFetch } from './auth';

export type Lot = {
  lot_id: string;
  lotName: string;
  address: string;
  capacity: number;
  ongoing_count: number;
  status: 'active' | 'archived';
  created_at?: string;
  updated_at?: string;
};

type GetLotsResponse = {
  message: string;
  data: Lot[];
  pagination: {
    current_page: number;
    total_pages: number;
    total_items: number;
    items_per_page: number;
  };
};

export type Slot = {
  slot_id?: string;
  slotID?: string;
  slotNumber: string;
  slot_type?: 'regular' | 'compact' | 'electric' | 'disabled' | 'VIP' | 'motorcycle';
  status?: 'available' | 'unavailable' | 'reserved';
  isOccupied?: boolean;
  /** 1-based row/column from backend; convert to 0-based for grid rendering. */
  position?: {
    row: number;
    column: number;
  };
  span?: {
    rows?: number;
    cols?: number;
  };
  reserved_until?: string | null;
};

export type MapLayout = {
  row: number;
  column: number;
  layoutData?: unknown[];
  slots?: Slot[];
};

export type Zone = {
  zone_id?: string;
  zoneID?: string;
  zoneName: string;
  floor: number;
  totalSpace: number;
  mapLayout?: MapLayout;
  lastUpdated?: string;
};

type GetZonesResponse = {
  message: string;
  data: Zone[];
};

type Cached<T> = {
  data: T;
  updatedAt: string;
};

const LOTS_CACHE_KEY = 'parking_lots_cache_v1';
const LOT_ZONES_CACHE_PREFIX = 'parking_lot_zones_cache_v1_';
const SESSIONS_CACHE_KEY = 'parking_sessions_cache_v1';

export async function loadCachedLots(): Promise<Cached<Lot[]> | null> {
  try {
    const raw = await AsyncStorage.getItem(LOTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<Lot[]>;
    if (!Array.isArray(parsed.data)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistLotsCache(lots: Lot[]): Promise<void> {
  try {
    const payload: Cached<Lot[]> = {
      data: lots,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(LOTS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Best-effort; ignore cache write failures
  }
}

export async function loadCachedLotZones(lotId: string): Promise<Cached<Zone[]> | null> {
  try {
    const key = `${LOT_ZONES_CACHE_PREFIX}${lotId}`;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<Zone[]>;
    if (!Array.isArray(parsed.data)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistLotZonesCache(lotId: string, zones: Zone[]): Promise<void> {
  try {
    const key = `${LOT_ZONES_CACHE_PREFIX}${lotId}`;
    const payload: Cached<Zone[]> = {
      data: zones,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Best-effort; ignore cache write failures
  }
}

// --- Sessions cache (offline support for history) ---

export type CachedSessionsPayload = {
  data: MobileSessionSummary[];
  pagination: { current_page: number; total_pages: number; total_items: number; items_per_page: number };
};

export async function loadCachedSessions(): Promise<Cached<CachedSessionsPayload> | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<CachedSessionsPayload>;
    if (!parsed.data || !Array.isArray(parsed.data.data)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistSessionsCache(payload: CachedSessionsPayload): Promise<void> {
  try {
    const cached: Cached<CachedSessionsPayload> = {
      data: payload,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(SESSIONS_CACHE_KEY, JSON.stringify(cached));
  } catch {
    // Best-effort
  }
}

/** Clear sessions cache (e.g. on logout so next user does not see previous user's data). */
export async function clearSessionsCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSIONS_CACHE_KEY);
  } catch {
    // Best-effort
  }
}

export async function getLots(): Promise<Lot[]> {
  const res = await authorizedFetch<GetLotsResponse>('/api/lots?status=active&limit=50', {
    method: 'GET',
  });
  return res.data ?? [];
}

export async function getLotZones(lotId: string): Promise<Zone[]> {
  const res = await authorizedFetch<GetZonesResponse>(`/api/lots/${encodeURIComponent(lotId)}/zones`, {
    method: 'GET',
  });
  return res.data ?? [];
}

export type AvailabilityLevel = 'low' | 'medium' | 'high' | 'full' | 'unknown';

export type AvailabilityLabel = {
  label: string;
  level: AvailabilityLevel;
  ratio: number | null;
};

export function getLotAvailabilityLabel(lot: Lot, occupiedRatioOverride?: number | null): AvailabilityLabel {
  if (!lot.capacity || lot.capacity <= 0) {
    return { label: 'Unknown', level: 'unknown', ratio: null };
  }

  const occupiedFromSessions = Math.max(0, lot.ongoing_count ?? 0);
  const fallbackRatio = Math.min(1, occupiedFromSessions / lot.capacity);
  const ratio =
    occupiedRatioOverride != null && Number.isFinite(occupiedRatioOverride)
      ? Math.min(1, Math.max(0, occupiedRatioOverride))
      : fallbackRatio;

  if (ratio === 0) {
    return { label: 'Empty', level: 'low', ratio };
  }
  if (ratio < 0.5) {
    return { label: 'Many free', level: 'low', ratio };
  }
  if (ratio < 0.85) {
    return { label: 'Filling up', level: 'medium', ratio };
  }
  if (ratio < 1) {
    return { label: 'Almost full', level: 'high', ratio };
  }
  return { label: 'Full', level: 'full', ratio };
}

export function isSlotAvailable(slot: Slot): boolean {
  if (slot.isOccupied === true) return false;
  const status = slot.status ?? 'available';
  if (status === 'available') return true;
  if (status === 'reserved') {
    if (!slot.reserved_until) return true;
    const until = new Date(slot.reserved_until);
    if (Number.isNaN(until.getTime())) return true;
    return until < new Date();
  }
  return false;
}

export type ZoneAvailability = {
  zone: Zone;
  totalSlots: number;
  availableSlots: number;
};

export function computeZoneAvailability(zone: Zone): ZoneAvailability {
  const slots = zone.mapLayout?.slots ?? [];
  const totalSlots = slots.length;
  const availableSlots = slots.filter(isSlotAvailable).length;
  return { zone, totalSlots, availableSlots };
}

export type FloorGroup = {
  floor: number;
  zones: ZoneAvailability[];
};

export function groupZonesByFloor(zones: Zone[]): FloorGroup[] {
  const byFloor = new Map<number, ZoneAvailability[]>();

  for (const zone of zones) {
    const floor = Number.isFinite(zone.floor) ? zone.floor : 1;
    const current = byFloor.get(floor) ?? [];
    current.push(computeZoneAvailability(zone));
    byFloor.set(floor, current);
  }

  return Array.from(byFloor.entries())
    .sort(([a], [b]) => a - b)
    .map(([floor, zonesForFloor]) => ({
      floor,
      zones: zonesForFloor,
    }));
}

// --- Session history & receipts (mobile) ---

export type MobileSessionSummary = {
  id: string;
  lotId: string;
  lotName?: string;
  vehiclePlate?: string;
  startTime: string;
  endTime: string | null;
  status: 'ongoing' | 'complete' | 'cancelled';
  billStatus: 'unpaid' | 'paid' | 'pending';
  totalAmount: number;
  currency: string;
  membershipCovered: boolean;
};

export type MobileSessionDetailReceipt = {
  amount: number;
  listPrice: number;
  discountAmount: number;
  method?: 'membership' | 'card' | 'cash' | 'wallet' | 'other';
  transactionId?: string;
  createdAt: string;
};

export type MobileSessionDetail = MobileSessionSummary & {
  durationMinutes: number;
  rateLabel: string;
  receipt: MobileSessionDetailReceipt;
};

type GetSessionsResponse = {
  message: string;
  data: MobileSessionSummary[];
  pagination: {
    current_page: number;
    total_pages: number;
    total_items: number;
    items_per_page: number;
  };
};

type GetSessionDetailResponse = {
  message: string;
  data: MobileSessionDetail;
};

export type SessionsQueryParams = {
  status?: 'ongoing' | 'complete';
  page?: number;
  limit?: number;
};

export async function getUserSessions(params: SessionsQueryParams = {}): Promise<GetSessionsResponse> {
  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set('status', params.status);
  if (params.page != null) searchParams.set('page', String(params.page));
  if (params.limit != null) searchParams.set('limit', String(params.limit));

  const queryString = searchParams.toString();
  const url = queryString ? `/api/sessions?${queryString}` : '/api/sessions';

  return authorizedFetch<GetSessionsResponse>(url, {
    method: 'GET',
  });
}

export async function getSessionById(sessionId: string): Promise<MobileSessionDetail> {
  const res = await authorizedFetch<GetSessionDetailResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}`,
    { method: 'GET' },
  );
  return res.data;
}

