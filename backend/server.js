require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const connectDB = require("./mongodb");

const app = express();
connectDB();

app.use(cors());
app.use(express.json());

// Routes
const membershipRoutes = require("./routes/membershipRoutes");
const nonMembershipRoutes = require("./routes/nonMembershipRoutes");

const SystemLogRoute = require("./routes/SystemLogRoute");
app.use("/SystemLog", SystemLogRoute);

app.use("/api/memberships", membershipRoutes);
app.use("/api/non-memberships", nonMembershipRoutes);


const userRoutes = require("./routes/users");
app.use("/users", userRoutes);

const adminRoutes = require("./routes/admins");
app.use("/api/admins", adminRoutes);

const lotRoutes = require("./routes/LotRoutes");
const zoneRoutes = require("./routes/zoneRoutes");
const deviceRoutes = require("./routes/deviceRoutes");
const kioskRoutes = require("./routes/kioskRoutes");
const guidanceRoutes = require("./routes/guidanceRoutes");
const layoutTemplateRoutes = require("./routes/layoutTemplateRoutes");

app.use("/api/lots/:lot_id/zones", zoneRoutes);
app.use("/api/layout-templates", layoutTemplateRoutes);
app.use("/api/lots", lotRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/kiosks", kioskRoutes);
app.use("/api/guidance", guidanceRoutes);

const sessionRoutes = require("./routes/SessionRoutes");
app.use("/api/sessions", sessionRoutes);

// Health check route
app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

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
