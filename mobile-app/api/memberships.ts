import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, authorizedFetch } from './auth';

const MEMBERSHIP_PLANS_CACHE_KEY = 'membership_plans_cache_v1';
const USER_MEMBERSHIP_CACHE_PREFIX = 'user_membership_cache_v1_';

type Cached<T> = { data: T; updatedAt: string };

export type MembershipPlan = {
  _id: string;
  membership_id: string;
  name: string;
  stat: {
    duration: number;
    price: { $numberDecimal?: string } | number | string;
  };
  created_at?: string;
  updated_at?: string;
};

export type UserWithMembership = {
  user_id: string;
  profile?: {
    full_name?: string;
  };
  membership_plan?: {
    status?: 'yes' | 'no';
    plan?: string;
    start_date?: string;
    end_date?: string;
  };
};

type GetMembershipsResponse = {
  success: boolean;
  data?: MembershipPlan[];
  message?: string;
};

type InitiateSepayPurchaseResponse = {
  success: boolean;
  data?: {
    payment_id: string;
    payment_url: string;
    provider: string;
    amount: number;
    currency: string;
  };
  message?: string;
};

type GetUserResponse = UserWithMembership;

export async function loadCachedMembershipPlans(): Promise<Cached<MembershipPlan[]> | null> {
  try {
    const raw = await AsyncStorage.getItem(MEMBERSHIP_PLANS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<MembershipPlan[]>;
    if (!parsed?.data || !Array.isArray(parsed.data)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistMembershipPlansCache(plans: MembershipPlan[]): Promise<void> {
  try {
    const payload: Cached<MembershipPlan[]> = {
      data: plans,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(MEMBERSHIP_PLANS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Best-effort
  }
}

export async function loadCachedUserWithMembership(userId: string): Promise<Cached<UserWithMembership> | null> {
  try {
    const key = `${USER_MEMBERSHIP_CACHE_PREFIX}${userId}`;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached<UserWithMembership>;
    if (!parsed?.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistUserWithMembershipCache(userId: string, data: UserWithMembership): Promise<void> {
  try {
    const key = `${USER_MEMBERSHIP_CACHE_PREFIX}${userId}`;
    const payload: Cached<UserWithMembership> = {
      data,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Best-effort
  }
}

/** Clear user-with-membership cache for the given user (e.g. on logout). */
export async function clearUserWithMembershipCache(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${USER_MEMBERSHIP_CACHE_PREFIX}${userId}`);
  } catch {
    // Best-effort
  }
}

export async function getCurrentUserWithMembership(userId: string): Promise<UserWithMembership> {
  const res = await authorizedFetch<GetUserResponse>(`/users/${encodeURIComponent(userId)}`, {
    method: 'GET',
  });
  return res;
}

export async function getMembershipPlans(): Promise<MembershipPlan[]> {
  const res = await authorizedFetch<GetMembershipsResponse>('/api/memberships', {
    method: 'GET',
  });
  return res.data ?? [];
}

export async function purchaseMembership(
  planMembershipId: string,
  payload?: { start_date?: string; payment_reference?: string },
): Promise<UserWithMembership> {
  const res = await authorizedFetch<UserWithMembership>(
    `/api/memberships/${encodeURIComponent(planMembershipId)}/purchase`,
    {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    },
  );
  return res;
}

export async function initiateSepayMembershipPurchase(
  planMembershipId: string,
  options?: { savePaymentMethod?: boolean; mobileDeepLinkBase?: string },
): Promise<{
  payment_id: string;
  payment_url: string;
  provider: string;
  amount: number;
  currency: string;
}> {
  const res = await authorizedFetch<InitiateSepayPurchaseResponse>(
    `/api/memberships/${encodeURIComponent(planMembershipId)}/purchase-sepay`,
    {
      method: 'POST',
      body: JSON.stringify({
        save_payment_method: options?.savePaymentMethod ?? false,
        ...(options?.mobileDeepLinkBase
          ? { mobile_deep_link_base: options.mobileDeepLinkBase }
          : {}),
      }),
    },
  );

  if (!res.success || !res.data) {
    throw new Error(res.message || 'Failed to initiate membership payment');
  }

  let url = res.data.payment_url;

  try {
    const parsed = new URL(url);
    // If backend used localhost/127.0.0.1, rewrite to use the same host as API_BASE_URL
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      const apiBase = new URL(API_BASE_URL);
      parsed.protocol = apiBase.protocol;
      parsed.host = apiBase.host;
      url = parsed.toString();
    }
  } catch {
    // Fallback for relative URLs or invalid URLs: prefix with API_BASE_URL
    if (!/^https?:\/\//i.test(url)) {
      url = `${API_BASE_URL}${url}`;
    }
  }

  return { ...res.data, payment_url: url };
}

type VerifySepayMembershipPaymentResponse = {
  success: boolean;
  data?: {
    transactionRef: string;
    paymentStatus: 'success' | 'pending' | 'failed' | 'cancelled';
    membershipStatus: 'active' | 'inactive';
    activatedAt?: string | null;
    message?: string;
  };
  message?: string;
};

export async function verifySepayMembershipPayment(paymentId: string): Promise<{
  transactionRef: string;
  paymentStatus: 'success' | 'pending' | 'failed' | 'cancelled';
  membershipStatus: 'active' | 'inactive';
  activatedAt?: string | null;
  message?: string;
}> {
  const res = await authorizedFetch<VerifySepayMembershipPaymentResponse>(
    `/api/memberships/payments/${encodeURIComponent(paymentId)}/verify-sepay`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );

  if (!res.success || !res.data) {
    throw new Error(res.message || 'Failed to verify membership payment');
  }

  return res.data;
}


