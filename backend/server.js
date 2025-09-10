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
const SystemLogRoute = require("./routes/SystemLogRoute");

app.use("/SystemLog", SystemLogRoute);

const membershipRoutes = require("./routes/membershipRoutes");

app.use("/api/memberships", membershipRoutes);

const userRoutes = require("./routes/users");

app.use("/users", userRoutes);

const adminRoutes = require("./routes/admins");

app.use("/api/admins", adminRoutes);

// Health check route
app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
