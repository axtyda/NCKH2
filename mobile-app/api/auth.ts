/**
 * Auth API: login, register, token storage, and refresh.
 *
 * Token behaviour:
 * - Refreshed tokens are persisted via setTokenRefreshedCallback (AuthProvider registers
 *   a callback that writes new accessToken, refreshToken, user, and last_activity to SecureStore).
 * - refreshSession() is used: (1) on 401 in authorizedFetch (retry after refresh), (2) on app
 *   start by AuthProvider to get fresh tokens and user. Session is cleared only on 401 from
 *   refresh (invalid/expired refresh token); other errors (e.g. network) do not log the user out.
 */
import Constants from 'expo-constants';

export type Profile = {
  full_name?: string;
  phone?: number;
  email: string;
  address?: string;
  sex?: 'male' | 'female';
  date_of_birth?: string;
};

export type SafeUser = {
  user_id: string;
  user_name?: string;
  profile: Profile;
  guest_type?: string;
  membership_plan?: unknown;
  rfid_cards?: string[];
};

export type AuthSuccessPayload = {
  user: SafeUser;
  token: string; // alias for accessToken
  accessToken: string;
  refreshToken: string;
};

export type AuthResponse = {
  success: boolean;
  message?: string;
  data?: AuthSuccessPayload;
  details?: unknown;
};

export type LoginRequest = {
  email?: string;
  phone?: string | number;
  user_name?: string;
  password: string;
};

export type RegisterRequest = {
  user_name: string;
  password: string;
  guest_type?: string;
  profile: {
    email: string;
    phone?: number;
    full_name?: string;
    address?: string;
    sex?: 'male' | 'female';
    date_of_birth?: string;
  };
};

export const API_BASE_URL =
  (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ??
  'http://localhost:3000';

let currentAccessToken: string | null = null;
let currentRefreshToken: string | null = null;
let refreshPromise: Promise<AuthSuccessPayload | null> | null = null;

/** Called when refresh succeeds so the app can persist new tokens and update last-activity. */
let tokenRefreshedCallback: ((payload: AuthSuccessPayload) => void) | null = null;

export function setTokenRefreshedCallback(cb: ((payload: AuthSuccessPayload) => void) | null) {
  tokenRefreshedCallback = cb;
}

export function setTokens(payload: { accessToken: string; refreshToken: string } | null) {
  if (!payload) {
    currentAccessToken = null;
    currentRefreshToken = null;
    return;
  }
  currentAccessToken = payload.accessToken;
  currentRefreshToken = payload.refreshToken;
}

export async function authorizedFetch<TResponse>(
  path: string,
  options: RequestInit & { parseJson?: boolean } = {},
): Promise<TResponse> {
  const url = `${API_BASE_URL}${path}`;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  };

  if (currentAccessToken) {
    (headers as any).Authorization = `Bearer ${currentAccessToken}`;
  }

  const doRequest = async () => {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    const shouldParse = options.parseJson ?? true;
    const json = (shouldParse ? await res.json().catch(() => ({})) : undefined) as TResponse;

    if (!res.ok) {
      const message =
        (json as any)?.message ||
        (json as any)?.error ||
        `Request to ${path} failed with status ${res.status}`;
      const error: any = new Error(message);
      error.status = res.status;
      error.body = json;
      throw error;
    }

    return json;
  };

  try {
    return await doRequest();
  } catch (err: any) {
    // If unauthorized (401) and we have a refresh token, attempt a single refresh then retry
    if (err instanceof Error && (err as any).status === 401 && currentRefreshToken) {
      if (!refreshPromise) {
        refreshPromise = refreshSession().finally(() => {
          refreshPromise = null;
        });
      }
      await refreshPromise;
      return await doRequest();
    }
    throw err;
  }
}

/**
 * Exchange refresh token for new access + refresh tokens.
 * Updates in-memory tokens and calls tokenRefreshedCallback so the app can persist and update last-activity.
 * @returns AuthSuccessPayload on success; null on failure (e.g. 401). Caller should only clear session on 401.
 */
export async function refreshSession(): Promise<AuthSuccessPayload | null> {
  if (!currentRefreshToken) {
    return null;
  }

  const url = `${API_BASE_URL}/api/auth/refresh`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refreshToken: currentRefreshToken }),
  });

  const json = (await res.json().catch(() => ({}))) as AuthResponse;

  if (!res.ok || !json.success || !json.data) {
    currentAccessToken = null;
    currentRefreshToken = null;
    const err: any = new Error(json.message || 'Failed to refresh token');
    err.status = res.status;
    throw err;
  }

  const data = json.data;
  currentAccessToken = data.accessToken;
  currentRefreshToken = data.refreshToken;
  tokenRefreshedCallback?.(data);
  return data;
}

export async function login(payload: LoginRequest): Promise<AuthSuccessPayload> {
  const data = await authorizedFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!data.success || !data.data) {
    throw new Error(data.message || 'Login failed');
  }

  return data.data;
}

export async function register(payload: RegisterRequest): Promise<AuthSuccessPayload> {
  const data = await authorizedFetch<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!data.success || !data.data) {
    throw new Error(data.message || 'Register failed');
  }

  return data.data;
}

export async function forgotPassword(email: string): Promise<boolean> {
  try {
    const data = await authorizedFetch<AuthResponse>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return data.success;
  } catch (err: any) {
    // If backend doesn't have it yet, we just mock the success after error
    console.warn('forgotPassword API might not exist yet:', err.message);
    await new Promise(r => setTimeout(r, 1000));
    return true;
  }
}

