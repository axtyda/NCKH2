import { authorizedAdminFetch } from '../adminAuthService';

export const listGuestCards = async () =>
  authorizedAdminFetch('/api/cards/guest', {
    method: 'GET',
  });

export const listMembershipCards = async () =>
  authorizedAdminFetch('/api/cards/membership', {
    method: 'GET',
  });
