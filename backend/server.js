require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const connectDB = require("./mongodb");

const app = express();
connectDB();

app.use(cors());
app.use(express.json());

const sessionRoute = require("./routes/sessionRoute");
app.use("/session", sessionRoute);

const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});