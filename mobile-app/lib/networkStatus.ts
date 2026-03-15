/**
 * Network status for offline sync. Wraps @react-native-community/netinfo.
 * Exposes isOnline (and isInternetReachable when available) for cache-first behavior and sync triggers.
 */
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

export type NetworkStatus = {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
  /** Convenience: treat as online only when we have a connection and (if known) internet is reachable. */
  isOnline: boolean;
};

function stateToStatus(state: NetInfoState | null): NetworkStatus {
  if (!state) {
    return { isConnected: null, isInternetReachable: null, isOnline: false };
  }
  const isConnected = state.isConnected ?? null;
  const isInternetReachable = state.isInternetReachable ?? null;
  const isOnline =
    isConnected === true && (isInternetReachable === null || isInternetReachable === true);
  return { isConnected, isInternetReachable, isOnline };
}

/**
 * Subscribe to network state changes. Returns an unsubscribe function.
 */
export function subscribeToNetworkStatus(callback: (status: NetworkStatus) => void): () => void {
  const unsubscribe = NetInfo.addEventListener((state) => {
    callback(stateToStatus(state));
  });
  return unsubscribe;
}

/**
 * Fetch current network state once (e.g. for one-off checks).
 */
export async function getNetworkStatus(): Promise<NetworkStatus> {
  const state = await NetInfo.fetch();
  return stateToStatus(state);
}
