import { authorizedAdminFetch } from '../adminAuthService';

/** GET /SystemLog/getAllSystemLog — list audit logs with pagination */
export async function getAllSystemLogs(params = {}) {
  const query = new URLSearchParams();
  if (params.page) query.set('page', params.page);
  if (params.limit) query.set('limit', params.limit);
  const qs = query.toString();

  return authorizedAdminFetch(`/SystemLog/getAllSystemLog${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

/** GET /SystemLog/getSystemLog/:id — get single log detail */
export async function getSystemLogById(id) {
  return authorizedAdminFetch(`/SystemLog/getSystemLog/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}
