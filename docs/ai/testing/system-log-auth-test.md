# Testing System Log admin-only authorization

How to verify that System Log endpoints require authentication and admin role (Finding #3 fix). Use **Postman** for all steps.

## Prerequisites

- Backend running: from `backend/`, run `node server.js` (or `npm start`).
- At least one admin: run `node scripts/seedAdmin.js` from `backend/` if needed (default: `user_name: "admin"`, `password: "admin123"`).
- `JWT_SECRET` set in `backend/.env`.
- Postman: import the collection `backend/postman/Parking-Lot-API.postman_collection.json` and set **base_url** (e.g. `http://localhost:3000`) in the collection or in an environment.

---

## 1. Get an admin token (Postman)

1. In the collection, open **Admins** → **Login admin**.
2. Set the request body to match your seed admin (default seed uses `"admin"` / `"admin123"`):
   - **Body** → raw → JSON:
   ```json
   {
     "user_name": "admin",
     "password": "admin123"
   }
   ```
   *(The collection may have `"admin1"`; change to `"admin"` if you used the default seed.)*
3. Send the request.
4. **Expected:** Status `200`, response like `{ "success": true, "data": { ..., "token": "eyJ..." } }`.
5. Copy the value of **data.token** (the long JWT string). You will use it in the next steps as the Bearer token.

**Optional:** In the **Tests** tab of Login admin, you can add a script to save the token to an environment variable so other requests can use it automatically, e.g.:
```javascript
const j = pm.response.json();
if (j.data && j.data.token) pm.environment.set('token', j.data.token);
```
Then in System Log requests, set **Authorization** → Type: Bearer Token → Token: `{{token}}`.

---

## 2. Test with valid admin token (should succeed)

1. Open **System Log** → **Get all system logs**.
2. Go to the **Authorization** tab:
   - Type: **Bearer Token**
   - Token: paste the JWT you copied (or `{{token}}` if you set it in the environment).
3. Send the request.

**Expected:** Status `200`, body is an array of logs (or `[]`).

Other System Log requests to test the same way (add the same Bearer token in **Authorization**):

| Request | Method | URL (collection path) | Expected |
|--------|--------|------------------------|----------|
| Get all system logs | GET | `{{base_url}}/SystemLog/getAllSystemLog` | 200 |
| Get system log by ID | GET | `{{base_url}}/SystemLog/getSystemLog/{{log_id}}` | 200 or 404 |
| Create system log | POST | `{{base_url}}/SystemLog/createSystemLog` | 201 |
| Update system log | PUT | `{{base_url}}/SystemLog/updateSystemLog` | 200 (body must include `_id`) |
| Delete system log | DELETE | `{{base_url}}/SystemLog/deleteSystemLog` | 200 (body must include `_id`) |

For **Get system log by ID**, set a **log_id** variable (e.g. copy an `_id` from the Get all system logs response). For **Update** and **Delete**, use the **Body** tab (raw JSON) with `"_id": "<log_id>"` plus any other fields for update.

---

## 3. Test without token (should get 401)

1. Open **System Log** → **Get all system logs**.
2. In **Authorization**, set Type to **No Auth** (or remove the Bearer token).
3. Send the request.

**Expected:** Status `401`, body like `{ "success": false, "message": "Missing or invalid authorization" }`.

---

## 4. Test with invalid or expired token (should get 401)

1. Open **System Log** → **Get all system logs**.
2. In **Authorization** → Bearer Token, enter an invalid value, e.g. `invalid.or.expired.token`.
3. Send the request.

**Expected:** Status `401`, body with message such as "Invalid token" or "Token expired".

---

## 5. Test 403 – admin-only (optional)

You get **403** only when the JWT is **valid** but the payload has `role` not equal to `"admin"`. The current app only issues admin tokens, so to test 403 you need a token with another role:

1. Go to [jwt.io](https://jwt.io).
2. Create a token signed with your **JWT_SECRET** (from `backend/.env`), payload e.g. `{ "sub": "any-id", "role": "viewer" }`.
3. In Postman, call **Get all system logs** (or any System Log request) with **Authorization** → Bearer Token set to that token.
4. **Expected:** Status `403`, body like `{ "success": false, "message": "Admin access required" }`.

---

## Quick checklist

| Test | Postman action | Expected |
|------|----------------|----------|
| Login → get token | Admins → Login admin (body: user_name + password) | 200, `data.token` present |
| System Log with Bearer token | System Log → Get all system logs, Auth = Bearer &lt;token&gt; | 200 |
| System Log without token | Get all system logs, Auth = No Auth | 401 |
| System Log with bad token | Get all system logs, Bearer = invalid string | 401 |
| Valid JWT with role ≠ admin | Get all system logs, Bearer = token from jwt.io with role "viewer" | 403 |

---

## Collection reference

- **Collection file:** `backend/postman/Parking-Lot-API.postman_collection.json`
- **Collection variable:** `base_url` (e.g. `http://localhost:3000`)
- **System Log folder:** contains Create, Get all, Get by ID; add Authorization (Bearer token) to all of them when testing authenticated access.
