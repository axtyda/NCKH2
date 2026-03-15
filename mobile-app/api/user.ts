/**
 * User profile and preferences API: GET/PUT /users/:uid.
 * Used for settings: profile edit and server-backed notification preferences.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authorizedFetch } from './auth';

const USER_PROFILE_CACHE_PREFIX = 'user_profile_cache_v1_';

type Cached<T> = { data: T; updatedAt: string };

export type UserPreferences = {
  notify_session_start?: boolean;
  notify_session_end?: boolean;
  notify_membership_expiry?: boolean;
};

export type UserProfilePayload = {
  profile?: {
    full_name?: string;
    email?: string;
    phone?: number;
  };
  password?: string;
  current_password?: string;
  preferences?: UserPreferences;
};

export type UserProfile = {
  user_id: string;
  user_name?: string;
  profile?: {
    full_name?: string;
    email?: string;
    phone?: number;
    address?: string;
    sex?: string;
    date_of_birth?: string;
  };
  preferences?: UserPreferences;
  membership_plan?: unknown;
  rfid_cards?: string[];
  guest_type?: string;
  created_at?: string;
  updated_at?: string;
};

export async function loadCachedUserProfile(uid: string): Promise<Cached<UserProfile> | null> {
  try {
    const key = `${USER_PROFILE_CACHE_PREFIX}${uid}`;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<UserProfile>;
    if (!parsed?.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistUserProfileCache(uid: string, profile: UserProfile): Promise<void> {
  try {
    const key = `${USER_PROFILE_CACHE_PREFIX}${uid}`;
    const payload: Cached<UserProfile> = {
      data: profile,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Best-effort
  }
}

/** Clear user profile cache for the given user (e.g. on logout). */
export async function clearUserProfileCache(uid: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`);
  } catch {
    // Best-effort
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile> {
  const res = await authorizedFetch<UserProfile>(`/users/${encodeURIComponent(uid)}`, {
    method: 'GET',
  });
  return res;
}

export async function updateUserProfile(
  uid: string,
  payload: UserProfilePayload,
): Promise<UserProfile> {
  const res = await authorizedFetch<UserProfile>(`/users/${encodeURIComponent(uid)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res;
}
