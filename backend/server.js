require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const connectDB = require("./mongodb");
const { authenticate, requireAdmin, authUnlessAdminLogin } = require("./middleware/auth");
const requestId = require("./middleware/requestId");
const { errorHandler } = require("./middleware/errorHandler");
const sessionRateLimiter = require("./middleware/rateLimitSession");

const app = express();
connectDB();

app.use(requestId);
app.use(cors());
app.use(express.json());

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

app.use("/SystemLog", authenticate, requireAdmin, SystemLogRoute);
app.use("/api/memberships", authenticate, membershipRoutes);
app.use("/api/non-memberships", authenticate, nonMembershipRoutes);
app.use("/users", authenticate, userRoutes);
// POST /api/admins/login is public; all other admin routes require auth
app.use("/api/admins", authUnlessAdminLogin, adminRoutes);
app.use("/api/lots/:lot_id/zones", authenticate, zoneRoutes);
app.use("/api/layout-templates", authenticate, layoutTemplateRoutes);
app.use("/api/lots", authenticate, lotRoutes);
app.use("/api/devices", authenticate, deviceRoutes);
app.use("/api/kiosks", authenticate, kioskRoutes);
app.use("/api/guidance", authenticate, guidanceRoutes);
app.use("/api/sessions", sessionRateLimiter, authenticate, sessionRoutes);

// Centralized error handler (must be after all routes)
app.use(errorHandler);

const server = http.createServer(app);

// WebSocket for real-time updates (slot occupancy, device control, kiosk override)
const { attachSocket } = require("./services/socketService");
const io = attachSocket(server);
app.set("io", io);

// MQTT (optional): set MQTT_ENABLED=true and MQTT_BROKER_URL
const mqttService = require("./services/mqttService");
mqttService.setIo(io);
mqttService.connect();

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
