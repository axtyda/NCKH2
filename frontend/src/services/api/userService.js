import { authorizedAdminFetch } from '../adminAuthService';

/** GET /users — list all users */
export async function listUsers() {
  return authorizedAdminFetch('/users', {
    method: 'GET',
  });
}

/** GET /users/:uid — get user by user_id */
export async function getUserById(uid) {
  return authorizedAdminFetch(`/users/${encodeURIComponent(uid)}`, {
    method: 'GET',
  });
}

/** POST /users/:uid/grant-membership — grant membership and optionally assign RFID
 *  Body: { plan, rfid?, start_date?, end_date? }
 */
export async function grantMembership(uid, data) {
  return authorizedAdminFetch(`/users/${encodeURIComponent(uid)}/grant-membership`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** POST /users/:uid/assign-rfid — assign RFID card to user
 *  Body: { rfid }
 */
export async function assignRfid(uid, rfid) {
  return authorizedAdminFetch(`/users/${encodeURIComponent(uid)}/assign-rfid`, {
    method: 'POST',
    body: JSON.stringify({ rfid }),
  });
}
