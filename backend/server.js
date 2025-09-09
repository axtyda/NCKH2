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

app.use("/api/memberships", membershipRoutes);
app.use("/api/non-memberships", nonMembershipRoutes);

const userRoutes = require("./routes/users");

app.use("/users", userRoutes);

// Health check route
app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
