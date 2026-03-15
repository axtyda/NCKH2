/**
 * Hook that exposes current network status (online/offline) for offline sync and UI.
 * Re-renders when network state changes.
 */
import { useEffect, useState } from 'react';

import {
  type NetworkStatus,
  getNetworkStatus,
  subscribeToNetworkStatus,
} from '@/lib/networkStatus';

export function useNetworkStatus(): NetworkStatus {
  const [status, setStatus] = useState<NetworkStatus>({
    isConnected: null,
    isInternetReachable: null,
    isOnline: false,
  });

  useEffect(() => {
    let cancelled = false;

    const apply = (next: NetworkStatus) => {
      if (!cancelled) setStatus(next);
    };

    getNetworkStatus().then(apply);
    const unsubscribe = subscribeToNetworkStatus(apply);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return status;
}
