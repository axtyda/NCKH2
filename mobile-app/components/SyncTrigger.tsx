/**
 * Runs sync on app launch (when online) and when network transitions from offline to online.
 * Must be mounted inside AuthProvider so it can access user id.
 */
import { useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { runSync } from '@/lib/syncEngine';

export function SyncTrigger() {
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  const prevOnlineRef = useRef<boolean | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const hasRunOnceRef = useRef(false);

  useEffect(() => {
    const userId = user?.user_id ?? null;
    const wasOffline = prevOnlineRef.current === false;
    const cameOnline = isOnline && wasOffline;
    const userIdJustSet = userId !== null && prevUserIdRef.current !== userId;

    prevOnlineRef.current = isOnline;
    prevUserIdRef.current = userId;

    if (!isOnline) return;

    const shouldRun = cameOnline || !hasRunOnceRef.current || userIdJustSet;
    if (!shouldRun) return;

    hasRunOnceRef.current = true;
    runSync(userId).catch(() => {
      // Sync errors are tracked per-domain in runSync; avoid unhandled rejection
    });
  }, [isOnline, user?.user_id]);

  return null;
}
