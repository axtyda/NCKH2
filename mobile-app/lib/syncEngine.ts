/**
 * Sync engine: pulls fresh data from backend and updates local caches.
 * Runs on app launch (when online) and when network becomes available.
 * Uses existing API clients; per-domain failures do not block other domains.
 */
import { getLots, getUserSessions, persistLotsCache, persistSessionsCache } from '@/api/parking';
import {
  getCurrentUserWithMembership,
  getMembershipPlans,
  persistMembershipPlansCache,
  persistUserWithMembershipCache,
} from '@/api/memberships';
import { getUserProfile, persistUserProfileCache } from '@/api/user';
import { getNetworkStatus } from './networkStatus';

export type SyncResult = {
  ok: boolean;
  lastSyncedAt: string;
  errors: Record<string, string>;
};

/**
 * Run a full sync: fetch lots, sessions, user profile, membership plans, and user-with-membership;
 * persist each to cache. When userId is null, only lots are synced (other endpoints require auth).
 * Call only when online; does not throw.
 */
export async function runSync(userId: string | null): Promise<SyncResult> {
  const result: SyncResult = {
    ok: true,
    lastSyncedAt: new Date().toISOString(),
    errors: {},
  };

  const status = await getNetworkStatus();
  if (!status.isOnline) {
    return result;
  }

  const syncLots = async () => {
    const lots = await getLots();
    await persistLotsCache(lots);
  };

  const syncSessions = async () => {
    const res = await getUserSessions({ status: 'complete', page: 1, limit: 10 });
    await persistSessionsCache({ data: res.data, pagination: res.pagination });
  };

  const syncUserProfile = async (uid: string) => {
    const profile = await getUserProfile(uid);
    await persistUserProfileCache(uid, profile);
  };

  const syncMembershipPlans = async () => {
    const plans = await getMembershipPlans();
    await persistMembershipPlansCache(plans);
  };

  const syncUserWithMembership = async (uid: string) => {
    const user = await getCurrentUserWithMembership(uid);
    await persistUserWithMembershipCache(uid, user);
  };

  const tasks: { name: string; run: () => Promise<void> }[] = [
    { name: 'lots', run: syncLots },
  ];

  if (userId) {
    tasks.push(
      { name: 'sessions', run: syncSessions },
      { name: 'userProfile', run: () => syncUserProfile(userId) },
      { name: 'membershipPlans', run: syncMembershipPlans },
      { name: 'userWithMembership', run: () => syncUserWithMembership(userId) },
    );
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));

  settled.forEach((outcome, i) => {
    const name = tasks[i].name;
    if (outcome.status === 'rejected') {
      result.ok = false;
      result.errors[name] = outcome.reason?.message ?? String(outcome.reason);
    }
  });

  return result;
}
