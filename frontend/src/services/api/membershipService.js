import { authorizedAdminFetch } from '../adminAuthService';

/** GET /api/memberships — list all membership plans */
export async function getAllMemberships() {
  return authorizedAdminFetch('/api/memberships', {
    method: 'GET',
  });
}

/** GET /api/memberships/:id — get membership by id */
export async function getMembershipById(id) {
  return authorizedAdminFetch(`/api/memberships/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}
