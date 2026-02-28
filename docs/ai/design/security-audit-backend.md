# Security Audit — Backend (Security-Patterns Skill)

**Date:** 2026-02-28  
**Scope:** Node.js/Express backend (auth, CORS, rate limiting, input validation, webhooks)

---

## Security Implementation Checklist


| Step                         | Status       | Notes                                                      |
| ---------------------------- | ------------ | ---------------------------------------------------------- |
| 1. Authentication strategy   | Done         | JWT (Bearer), HS256, `authenticate` middleware             |
| 2. Authorization model       | Partial      | RBAC: admin, kiosk, user; `requireAdmin`, `requireRole`    |
| 3. Password hashing          | (N/A)        | Admin login handled externally or bcrypt in User model     |
| 4. Secrets management        | Done         | Env vars (JWT_SECRET, etc.) via dotenv                     |
| 5. Encryption (transit/rest) | Gap          | No HTTPS redirect or HSTS                                   |
| 6. CORS                      | Done         | Explicit origins (CORS_ORIGINS, FRONTEND_URL)              |
| 7. Rate limiting             | Partial      | Sessions only; admin login, webhook, occupancy not limited |
| 8. Input validation          | Gap          | Occupancy and some endpoints lack schema validation        |
| 9. Webhook verification      | **Critical** | SePay webhook does not verify signature/HMAC               |


---

## Findings

### 1. CORS — Allows All Origins (Anti-Pattern)

**Location:** `server.js` line 19

```javascript
app.use(cors());  // origin: *, credentials: false
```

**Skill guidance:** `cors({ origin: '*' })` is wrong; use explicit allowed origins.

**Recommendation:**

```javascript
const ALLOWED_ORIGINS = [
  process.env.FRONTEND_URL,
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000'] : []),
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) cb(null, true);
    else cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
```

---

### 2. Webhook Signature Verification — Critical Vulnerability

**Location:** `SepayAdapter.verifyWebhook`, `paymentRoutes.js`

`verifyWebhook` accepts payload and headers but **does not verify signature/HMAC**. An attacker can POST to `/api/payments/webhook` with a forged payload and mark any session as paid.

**Skill guidance:** Webhooks from payment gateways MUST verify cryptographic signatures (HMAC, webhook secret).

**Recommendation:**

- Add signature verification per SePay’s webhook docs (e.g. HMAC-SHA256 on body using `SEPAY_WEBHOOK_SECRET`).
- Reject requests with invalid or missing signature (401/403).
- Remove or restrict `console.log` of raw webhook payloads before production.

---

### 3. Occupancy API — Authorization and Input Validation

**Authorization:**

- POST occupancy is behind `authenticate` only (any role: admin, kiosk, user).
- Any authenticated user can report slot occupancy; risk of fake occupancy reports.
- **Recommendation:** `requireRole(['admin', 'kiosk'])` for POST occupancy (IoT proxies, kiosks only).

**Input validation:**

- Body fields `status`, `sensor_id`, `detector_id`, `session_id`, `detection_confidence` have no schema validation.
- Possible issues: unbounded string length, invalid `detection_confidence`, injection into history.
- **Recommendation:** Validate with schema (zod/joi):
  - `status`: enum `['occupied', 'vacant']`
  - `sensor_id`, `detector_id`, `session_id`: string, max length 64
  - `detection_confidence`: number in [0, 1]

---

### 4. Rate Limiting Gaps


| Endpoint                | Current       | Recommendation                      |
| ----------------------- | ------------- | ----------------------------------- |
| `/api/admins/login`     | None          | 5 attempts / 15 min (brute force)   |
| `/api/payments/webhook` | None          | Consider IP allowlist or rate limit |
| POST occupancy          | None          | Optional: limit per user/IP         |
| Sessions                | 60/min per IP | Acceptable                          |


**Recommendation:** Add rate limit for admin login.

---

### 5. Security Headers

**Location:** No helmet middleware.

**Recommendation:**

```javascript
const helmet = require('helmet');
app.use(helmet());
```

Sets `X-Content-Type-Options`, `X-Frame-Options`, etc.

---

### 6. HTTPS and HSTS

**Current:** No explicit HTTPS redirect or HSTS.

**Recommendation (production):**

```javascript
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.headers['x-forwarded-proto'] !== 'https') {
      return res.redirect(301, `https://${req.hostname}${req.url}`);
    }
    next();
  });
  app.use((req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
}
```

---

### 7. JWT and Auth — What’s Good

- Bearer token, HS256, algorithms allowlist.
- Separate handling for expired vs invalid token.
- 500 when JWT_SECRET missing.
- `requireAdmin`, `requireRole` used where needed (entry, exit-override, etc.).

---

### 8. MQTT (Occupancy from IoT)

- MQTT handler runs server-side; messages come from broker, not HTTP.
- Broker access control and TLS are separate infra concerns.
- No direct auth on MQTT messages; trust is via network/broker config.

---

## Summary of Actions


| Priority     | Action                                                  | Status                        |
| ------------ | ------------------------------------------------------- | ----------------------------- |
| **Critical** | Add webhook signature verification for SePay            | Done (X-Secret-Key per IPN doc) |
| **High**     | Restrict CORS to explicit origins                       | Done                          |
| **High**     | Add `requireRole(['admin','kiosk'])` for POST occupancy | Done                          |
| **Medium**   | Add rate limit for admin login                          | Done                          |
| **Medium**   | Add helmet middleware                                   | Done                          |
| **Medium**   | Add input validation for occupancy body                 | Pending                       |
| **Low**      | HTTPS redirect + HSTS in production                     | Pending                       |
| **Low**      | Remove/reduce webhook debug logging                     | Done                          |


### Implemented (2026-02-28)

- **CORS:** Uses `CORS_ORIGINS` (comma-separated) or `FRONTEND_URL`; dev fallback to localhost.
- **Helmet:** Security headers enabled.
- **Admin login:** Rate limit 5 req/15 min (configurable via `ADMIN_LOGIN_RATE_LIMIT_MAX`, `ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS`).
- **Occupancy POST:** Restricted to `admin` and `kiosk` roles.
- **SePay webhook:** X-Secret-Key verification using `crypto.timingSafeEqual`; 401 on auth failure; debug `console.log` removed. Configure SePay IPN auth type = SECRET_KEY in Payment Gateway → Configuration → IPN.
- **SePay checkout redirect:** Helmet CSP `form-action` allows `https://pay-sandbox.sepay.vn` and `https://pay.sepay.vn` so the checkout form can POST to SePay. Auto-submit uses external script (`/api/payments/sepay/checkout-submit.js`) instead of inline script to satisfy `script-src 'self'`.

---

## References

- [Security-Patterns Skill](.cursor/skills/security-patterns/SKILL.md)
- [knowledge-backend.md](../implementation/knowledge-backend.md)

