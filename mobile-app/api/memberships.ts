import { authorizedFetch } from './auth';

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

