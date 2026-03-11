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
let refreshPromise: Promise<void> | null = null;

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
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      await refreshPromise;
      return await doRequest();
    }
    throw err;
  }
}

async function refreshAccessToken(): Promise<void> {
  if (!currentRefreshToken) {
    throw new Error('No refresh token available');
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
    throw new Error(json.message || 'Failed to refresh token');
  }

  currentAccessToken = json.data.accessToken;
  currentRefreshToken = json.data.refreshToken;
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

