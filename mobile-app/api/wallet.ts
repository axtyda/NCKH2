import { authorizedFetch } from './auth';

export type WalletSummary = {
  wallet_id: string;
  auto_renew_enabled: boolean;
  auto_renew_membership?: string;
  default_payment_method?: string | null;
};

export type WalletPaymentMethod = {
  id: string;
  provider: string;
  label?: string;
  status: 'active' | 'inactive' | 'expired';
};

type GetWalletResponse = {
  success: boolean;
  data?: {
    wallet: WalletSummary;
    payment_methods: WalletPaymentMethod[];
  };
  message?: string;
};

type UpdateAutoRenewResponse = {
  success: boolean;
  data?: {
    auto_renew_enabled: boolean;
    membership_id?: string;
    wallet_payment_method_id?: string;
  };
  message?: string;
};

export async function getWallet(): Promise<{
  wallet: WalletSummary;
  payment_methods: WalletPaymentMethod[];
}> {
  const res = await authorizedFetch<GetWalletResponse>('/api/mobile/wallet', {
    method: 'GET',
  });

  if (!res.success || !res.data) {
    throw new Error(res.message || 'Failed to load wallet');
  }

  return res.data;
}

export async function updateAutoRenew(params: {
  enabled: boolean;
  paymentMethodId?: string;
}): Promise<UpdateAutoRenewResponse['data']> {
  const res = await authorizedFetch<UpdateAutoRenewResponse>('/api/mobile/wallet/auto-renew', {
    method: 'PATCH',
    body: JSON.stringify({
      enabled: params.enabled,
      paymentMethodId: params.paymentMethodId,
    }),
  });

  if (!res.success || !res.data) {
    throw new Error(res.message || 'Failed to update auto-renew');
  }

  return res.data;
}

