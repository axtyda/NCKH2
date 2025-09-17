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

const membershipRoutes = require("./routes/MembershipRoutes");
app.use("/api/memberships", membershipRoutes);
app.use("/api/non-memberships", nonMembershipRoutes);


const userRoutes = require("./routes/Users");
app.use("/users", userRoutes);

const adminRoutes = require("./routes/Admins");
app.use("/api/admins", adminRoutes);

const lotRoutes = require("./routes/LotRoutes");
app.use("/api/lots", lotRoutes);

const sessionRoutes = require("./routes/SessionRoutes");
app.use("/api/sessions", sessionRoutes);

// Health check route
app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
