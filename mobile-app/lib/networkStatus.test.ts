import type { NetInfoState } from '@react-native-community/netinfo';

/** Minimal state shape our code uses; cast to avoid full NetInfo typings in tests. */
const onlineState: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'> = {
  isConnected: true,
  isInternetReachable: true,
};

jest.mock('@react-native-community/netinfo', () => {
  let listener: ((state: NetInfoState) => void) | null = null;
  let lastState: NetInfoState = onlineState as NetInfoState;
  return {
    __esModule: true,
    default: {
      fetch: jest.fn(() => Promise.resolve(lastState)),
      addEventListener: jest.fn((cb: (state: NetInfoState) => void) => {
        listener = cb;
        cb(lastState);
        return () => {
          listener = null;
        };
      }),
      __setState(state: NetInfoState) {
        lastState = state;
        listener?.(state);
      },
    },
  };
});

const NetInfo = require('@react-native-community/netinfo').default as {
  fetch: jest.Mock;
  addEventListener: jest.Mock;
  __setState: (state: NetInfoState) => void;
};

describe('networkStatus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    NetInfo.__setState(onlineState as NetInfoState);
  });

  describe('getNetworkStatus', () => {
    it('returns isOnline true when connected and internet reachable', async () => {
      const { getNetworkStatus } = await import('./networkStatus');
      const status = await getNetworkStatus();
      expect(status.isConnected).toBe(true);
      expect(status.isInternetReachable).toBe(true);
      expect(status.isOnline).toBe(true);
    });

    it('returns isOnline false when not connected', async () => {
      NetInfo.__setState({
        isConnected: false,
        isInternetReachable: false,
      } as NetInfoState);
      const { getNetworkStatus } = await import('./networkStatus');
      const status = await getNetworkStatus();
      expect(status.isConnected).toBe(false);
      expect(status.isOnline).toBe(false);
    });

    it('treats isInternetReachable null as online when connected', async () => {
      NetInfo.__setState({
        isConnected: true,
        isInternetReachable: null,
      } as NetInfoState);
      const { getNetworkStatus } = await import('./networkStatus');
      const status = await getNetworkStatus();
      expect(status.isOnline).toBe(true);
    });
  });

  describe('subscribeToNetworkStatus', () => {
    it('calls callback with current state and on updates', async () => {
      const { subscribeToNetworkStatus } = await import('./networkStatus');
      const cb = jest.fn();
      const unsubscribe = subscribeToNetworkStatus(cb);
      expect(cb).toHaveBeenCalled();
      expect(cb.mock.calls[0][0].isOnline).toBe(true);

      NetInfo.__setState({
        isConnected: false,
        isInternetReachable: false,
      } as NetInfoState);
      expect(cb).toHaveBeenCalledTimes(2);
      expect(cb.mock.calls[1][0].isOnline).toBe(false);

      unsubscribe();
      NetInfo.__setState(onlineState as NetInfoState);
      expect(cb).toHaveBeenCalledTimes(2);
    });
  });
});
