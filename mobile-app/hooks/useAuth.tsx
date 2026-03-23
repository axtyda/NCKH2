import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import {
  type AuthSuccessPayload,
  type LoginRequest,
  type RegisterRequest,
  login as loginApi,
  register as registerApi,
  setTokens,
  setTokenRefreshedCallback,
  refreshSession,
} from '@/api/auth';
import {
  clearUserWithMembershipCache,
  getCurrentUserWithMembership,
  persistUserWithMembershipCache,
} from '@/api/memberships';
import { clearSessionsCache } from '@/api/parking';
import { clearUserProfileCache } from '@/api/user';

/**
 * Auth context: user, login, register, logout, refreshUser.
 *
 * Token and user data behaviour:
 * - Inactivity: if last_activity_at (SecureStore) is older than INACTIVITY_DAYS (7), we clear
 *   auth on load and require re-login. last_activity_at is set on login, register, and whenever
 *   tokens are refreshed (via tokenRefreshedCallback).
 * - User data is the single source of truth for UI (e.g. History for past members: active
 *   membership or retained RFID after expiry; plus other membership UI). It is
 *   requested: (1) on app start via refreshSession() response (backend returns user); (2) when
 *   app returns to foreground (AppState 'active' → refreshUser() → GET /users/:id). We do not
 *   refresh on every tab/screen focus; the app loads based on the response from those two moments.
 */
type AuthContextValue = {
  user: AuthSuccessPayload['user'] | null;
  token: string | null;
  initializing: boolean;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const TOKEN_KEY = 'auth_access_token';
const REFRESH_TOKEN_KEY = 'auth_refresh_token';
const USER_KEY = 'auth_user';
const LAST_ACTIVITY_KEY = 'auth_last_activity_at';

/** Inactivity window: if user has not opened the app for this many days, require re-login. */
const INACTIVITY_DAYS = 7;

function isWithinInactivityWindow(lastActivityAt: string | null): boolean {
  if (!lastActivityAt) return false;
  const at = Date.parse(lastActivityAt);
  if (Number.isNaN(at)) return false;
  const cutoff = Date.now() - INACTIVITY_DAYS * 24 * 60 * 60 * 1000;
  return at >= cutoff;
}

async function loadStoredAuth(): Promise<AuthSuccessPayload | null> {
  const [accessToken, refreshToken, userJson, lastActivityAt] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
    SecureStore.getItemAsync(USER_KEY),
    SecureStore.getItemAsync(LAST_ACTIVITY_KEY),
  ]);

  if (!accessToken || !refreshToken || !userJson) {
    return null;
  }

  if (lastActivityAt != null && !isWithinInactivityWindow(lastActivityAt)) {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(LAST_ACTIVITY_KEY),
    ]);
    return null;
  }

  try {
    const user = JSON.parse(userJson) as AuthSuccessPayload['user'];
    return {
      user,
      token: accessToken,
      accessToken,
      refreshToken,
    };
  } catch {
    return null;
  }
}

async function persistAuth(payload: AuthSuccessPayload | null): Promise<void> {
  if (!payload) {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(LAST_ACTIVITY_KEY),
    ]);
    return;
  }

  const lastActivity = new Date().toISOString();
  await Promise.all([
    SecureStore.setItemAsync(TOKEN_KEY, payload.accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, payload.refreshToken),
    SecureStore.setItemAsync(USER_KEY, JSON.stringify(payload.user)),
    SecureStore.setItemAsync(LAST_ACTIVITY_KEY, lastActivity),
  ]);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSuccessPayload['user'] | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);
  const logoutRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let isMounted = true;

    setTokenRefreshedCallback((payload: AuthSuccessPayload) => {
      setUser(payload.user);
      setToken(payload.accessToken);
      setTokens({
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken,
      });
      const lastActivity = new Date().toISOString();
      SecureStore.setItemAsync(TOKEN_KEY, payload.accessToken);
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, payload.refreshToken);
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(payload.user));
      SecureStore.setItemAsync(LAST_ACTIVITY_KEY, lastActivity);
    });

    return () => {
      setTokenRefreshedCallback(null);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    loadStoredAuth()
      .then((stored) => {
        if (!isMounted) return;
        if (!stored) {
          setInitializing(false);
          return;
        }
        setUser(stored.user);
        setToken(stored.token);
        setTokens({
          accessToken: stored.accessToken,
          refreshToken: stored.refreshToken,
        });
        setInitializing(false);

        refreshSession()
          .then((payload) => {
            if (!isMounted) return;
            if (!payload) {
              logoutRef.current();
            }
          })
          .catch((err: { status?: number }) => {
            if (!isMounted) return;
            if (err?.status === 401) {
              logoutRef.current();
            }
          });
      })
      .catch(() => {
        if (isMounted) setInitializing(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleLoginOrRegister = useCallback(async (result: AuthSuccessPayload) => {
    setUser(result.user);
    setToken(result.token);
    setTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
    await persistAuth(result);
  }, []);

  const login = useCallback(
    async (payload: LoginRequest) => {
      const result = await loginApi(payload);
      await handleLoginOrRegister(result);
    },
    [handleLoginOrRegister],
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      const result = await registerApi(payload);
      await handleLoginOrRegister(result);
    },
    [handleLoginOrRegister],
  );

  const logout = useCallback(async () => {
    const uid = user?.user_id;
    setUser(null);
    setToken(null);
    setTokens(null);
    await persistAuth(null);
    // Clear sensitive offline caches so next user does not see previous user's data.
    if (uid) {
      await clearSessionsCache();
      await clearUserProfileCache(uid);
      await clearUserWithMembershipCache(uid);
    }
  }, [user?.user_id]);

  logoutRef.current = logout;

  const refreshUser = useCallback(async () => {
    if (!user) return;
    const updated = await getCurrentUserWithMembership(user.user_id);
    setUser(updated as any);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(updated));
    void persistUserWithMembershipCache(user.user_id, updated);
  }, [user]);

  const refreshUserRef = useRef(refreshUser);
  refreshUserRef.current = refreshUser;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState !== 'active') return;
      refreshUserRef.current?.();
    });
    return () => subscription.remove();
  }, []);

  const value: AuthContextValue = {
    user,
    token,
    initializing,
    login,
    register,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

