const path = require("path");
// Always load .env from the backend directory, regardless of process.cwd()
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const http = require("http");

const connectDB = require("./mongodb");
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
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use("/api/sessions", sessionPayloadParser, sessionFormParser);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check (public)
app.get("/", (req, res) => {
  res.json({ status: "ok" });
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
