import { API_BASE_URL, authorizedFetch } from './auth';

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
  options?: { savePaymentMethod?: boolean },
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


