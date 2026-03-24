const path = require("path");
// Always load .env from the backend directory, regardless of process.cwd()
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const http = require("http");

const connectDB = require("./mongodb");
const Payment = require("./models/Payment");
const {
  isAllowedMobileDeepLinkBase,
  normalizeMobileDeepLinkBase,
} = require("./lib/safeMobileDeepLinkBase");
const configService = require("./services/configService");
const { authenticate, requireAdmin, authUnlessAdminLogin } = require("./middleware/auth");
const requestId = require("./middleware/requestId");
const { errorHandler } = require("./middleware/errorHandler");
const sessionRateLimiter = require("./middleware/rateLimitSession");

const app = express();
const sessionPayloadParser = express.json({ limit: "20mb" });
const sessionFormParser = express.urlencoded({ extended: true, limit: "20mb" });

async function bootstrap() {
  await connectDB();
  await configService.init();
}

app.use(requestId);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        // Allow checkout form to POST to SePay (sandbox + production)
        "form-action": ["'self'", "https://pay-sandbox.sepay.vn", "https://pay.sepay.vn"],
      },
    },
  })
);

// CORS: read from config at request time (cors_origins, frontend_url, node_env)
app.use(
  cors({
    origin: (origin, cb) => {
      const corsOrigins = (configService.get('cors_origins') || '').split(',').map((o) => o.trim()).filter(Boolean)
        || (configService.get('frontend_url') ? [configService.get('frontend_url')] : [])
        || (configService.get('node_env') !== 'production' ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : []);
      if (!origin || corsOrigins.length === 0 || corsOrigins.includes(origin)) cb(null, true);
      else cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-password"],
  })
);
app.use("/api/sessions", sessionPayloadParser, sessionFormParser);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check (public)
app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

// SePay browser return page. This page is loaded inside the in-app browser and
// immediately redirects users back into the mobile app deep-link route.
app.get("/sepay/result", async (req, res) => {
  const first = (value) => (Array.isArray(value) ? value[0] : value);
  const decQuery = (value) => {
    const s = first(value);
    if (s == null || s === "") return "";
    const t = String(s).trim();
    try {
      return decodeURIComponent(t);
    } catch {
      return t;
    }
  };
  const q = req.query || {};
  const paymentId =
    decQuery(q.payment_id) ||
    decQuery(q.paymentId) ||
    decQuery(q.order_invoice_number) ||
    decQuery(q.order_invoice_no) ||
    decQuery(q.order_no) ||
    decQuery(q.session_id) ||
    decQuery(q.invoice_number) ||
    "";

  const params = new URLSearchParams();
  if (paymentId) params.set("payment_id", String(paymentId));
  if (first(q.status)) params.set("provider_status", String(first(q.status)));
  if (first(q.gateway_status)) params.set("gateway_status", String(first(q.gateway_status)));
  if (first(q.transaction_id)) params.set("transaction_id", String(first(q.transaction_id)));
  if (first(q.order_status)) params.set("order_status", String(first(q.order_status)));

  const fallbackBase =
    configService.get("mobile_app_deep_link_base") ||
    configService.get("expo_deep_link_base") ||
    process.env.MOBILE_APP_DEEP_LINK_BASE ||
    process.env.EXPO_DEEP_LINK_BASE ||
    "exp://127.0.0.1:8081/--";

  let mobileDeepLinkBase = fallbackBase;

  const returnTokenRaw = first(q.sepay_rt);
  const returnToken =
    returnTokenRaw != null && String(returnTokenRaw).trim() !== ""
      ? String(returnTokenRaw).trim()
      : "";
  if (returnToken && /^[a-f0-9]{32}$/i.test(returnToken)) {
    try {
      const row = await Payment.findOne({ sepay_return_token: returnToken })
        .select("mobile_deep_link_base")
        .lean()
        .exec();
      const fromPayment = row && row.mobile_deep_link_base;
      if (fromPayment && isAllowedMobileDeepLinkBase(fromPayment)) {
        mobileDeepLinkBase = normalizeMobileDeepLinkBase(fromPayment);
      }
    } catch {
      // ignore; try payment id or fallback
    }
  }

  if (paymentId) {
    try {
      const row = await Payment.findOne({ payment_id: String(paymentId) })
        .select("mobile_deep_link_base")
        .lean()
        .exec();
      const fromPayment = row && row.mobile_deep_link_base;
      if (fromPayment && isAllowedMobileDeepLinkBase(fromPayment)) {
        mobileDeepLinkBase = normalizeMobileDeepLinkBase(fromPayment);
      }
    } catch {
      // ignore; use fallbackBase
    }
  }

  const deepLinkTarget = `${mobileDeepLinkBase.replace(/\/+$/, "")}/membership/payment-return${
    params.toString() ? `?${params.toString()}` : ""
  }`;

  const safeHref = String(deepLinkTarget)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Redirecting to app...</title>
  </head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; text-align: center;">
    <p>Redirecting back to app...</p>
    <p>If you are not redirected, tap the button below.</p>
    <a href="${safeHref}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#2563EB;color:#fff;text-decoration:none;">Open app</a>
    <script>
      (function () {
        var redirected = false;
        function openApp() {
          if (redirected) return;
          redirected = true;
          window.location.replace(${JSON.stringify(deepLinkTarget)});
        }
        // Single automatic redirect attempt to avoid multiple app openings.
        setTimeout(openApp, 200);
      })();
    </script>
  </body>
</html>`;

  res.set("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
});


// Routes (protected unless noted)
const membershipRoutes = require("./routes/membershipRoutes");
const nonMembershipRoutes = require("./routes/nonMembershipRoutes");
const SystemLogRoute = require("./routes/SystemLogRoute");
const userRoutes = require("./routes/users");
const adminRoutes = require("./routes/admins");
const lotRoutes = require("./routes/LotRoutes");
const zoneRoutes = require("./routes/zoneRoutes");
const deviceRoutes = require("./routes/deviceRoutes");
const kioskRoutes = require("./routes/kioskRoutes");
const guidanceRoutes = require("./routes/guidanceRoutes");
const layoutTemplateRoutes = require("./routes/layoutTemplateRoutes");
const sessionRoutes = require("./routes/SessionRoutes");
const memberHistoryGuard = require("./middleware/memberHistoryGuard");
const paymentRoutes = require("./routes/paymentRoutes");
const walletRoutes = require("./routes/walletRoutes");
const configRoutes = require("./routes/configRoutes");
const authRoutes = require("./routes/authRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const cardRoutes = require("./routes/cardRoutes");

// Public user auth endpoints (mobile app)
app.use("/api/auth", authRoutes);

app.use("/SystemLog", authenticate, requireAdmin, SystemLogRoute);
app.use("/api/memberships", authenticate, membershipRoutes);
app.use("/api/non-memberships", authenticate, nonMembershipRoutes);
app.use("/users", authenticate, userRoutes);
// Alias for desktop admin app (kept for backward compatibility)
app.use("/api/users", authenticate, userRoutes);
// POST /api/admins/login is public; all other admin routes require auth
app.use("/api/admins", authUnlessAdminLogin, adminRoutes);
app.use("/api/lots/:lot_id/zones", authenticate, zoneRoutes);
app.use("/api/layout-templates", authenticate, layoutTemplateRoutes);
app.use("/api/lots", authenticate, lotRoutes);
app.use("/api/devices", authenticate, deviceRoutes);
app.use("/api/kiosks", authenticate, kioskRoutes);
app.use("/api/guidance", authenticate, guidanceRoutes);
app.use("/api/sessions", sessionRateLimiter, authenticate, memberHistoryGuard, sessionRoutes);
app.use("/api/config", authenticate, requireAdmin, configRoutes);
app.use("/api/settings", authenticate, settingsRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/mobile/wallet", walletRoutes);
app.use("/api/cards", cardRoutes);

// Centralized error handler (must be after all routes)
app.use(errorHandler);

const server = http.createServer(app);

// WebSocket for real-time updates (slot occupancy, device control, kiosk override)
const { attachSocket } = require("./services/socketService");
const io = attachSocket(server);
app.set("io", io);

// MQTT (optional): connect after config init
const mqttService = require("./services/mqttService");
mqttService.setIo(io);

bootstrap()
  .then(() => {
    mqttService.connect();
    const PORT = configService.get('port') || 3000;
    server.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Bootstrap failed:", err);
    process.exit(1);
  });
