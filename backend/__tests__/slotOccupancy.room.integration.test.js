/**
 * Integration test: slot_occupancy is emitted only to clients in the lot room.
 * Clients must call subscribe_lot(lot_id) to receive slot_occupancy.
 */
const express = require("express");
const http = require("http");
const request = require("supertest");
const mongoose = require("mongoose");
const { io: ioClient } = require("socket.io-client");

const connectDB = require("../mongodb");
const { attachSocket } = require("../services/socketService");
const zoneRoutes = require("../routes/zoneRoutes");
const Lot = require("../models/Lot");
const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
const { getZoneFromLot, getSlotFromZone } = require("../lib/lotHelpers");

let server;
let app;
let baseURL;

function authMiddleware(req, res, next) {
  req.user = { id: "int-test-admin", role: "admin" };
  next();
}

beforeAll(async () => {
  await connectDB();

  app = express();
  app.use(express.json());
  app.use("/api/lots/:lot_id/zones", authMiddleware, zoneRoutes);

  server = http.createServer(app);
  const io = attachSocket(server);
  app.set("io", io);

  await new Promise((resolve) => server.listen(0, () => resolve()));
  const port = server.address().port;
  baseURL = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.close();
});

beforeEach(async () => {
  await Lot.deleteMany({});
  await SlotOccupancyHistory.deleteMany({});
});

async function createTestLot(extra = {}) {
  const lot = new Lot({
    lotName: "Socket Test Lot",
    address: "Test Address",
    capacity: 10,
    ...extra,
  });
  if (!lot.lot_id) {
    lot.lot_id = `LOT-${lot._id.toString().slice(-8)}`;
  }
  await lot.save();
  return lot;
}

async function createTestZone(lotId) {
  const res = await request(app)
    .post(`/api/lots/${lotId}/zones`)
    .send({ zoneName: "Zone A", floor: 1 })
    .expect(201);
  return res.body.data;
}

async function createTestSlot(lotId, zoneId) {
  const res = await request(app)
    .post(`/api/lots/${lotId}/zones/${zoneId}/slots`)
    .send({ slotNumber: "1", position: { x: 0, y: 0 } })
    .expect(201);
  return res.body.data;
}

describe("slot_occupancy room-based emit", () => {
  test("client in lot room receives slot_occupancy; client not in room does not", async () => {
    const lot = await createTestLot();
    const zone = await createTestZone(lot.lot_id);
    const zoneId = zone.zone_id || zone.zoneID?.toString();
    const slot = await createTestSlot(lot.lot_id, zoneId);
    const slotId = slot.slot_id || slot.slotNumber;

    const receivedInRoom = [];
    const receivedOther = [];

    const clientInRoom = ioClient(baseURL, { transports: ["websocket"], forceNew: true });
    const clientNotInRoom = ioClient(baseURL, { transports: ["websocket"], forceNew: true });

    await new Promise((resolve) => clientInRoom.on("connect", resolve));
    await new Promise((resolve) => clientNotInRoom.on("connect", resolve));

    clientInRoom.emit("subscribe_lot", lot.lot_id);
    clientInRoom.on("slot_occupancy", (data) => receivedInRoom.push(data));
    clientNotInRoom.on("slot_occupancy", (data) => receivedOther.push(data));

    await new Promise((r) => setTimeout(r, 50));

    await request(app)
      .post(`/api/lots/${lot.lot_id}/zones/${zoneId}/slots/${slotId}/occupancy`)
      .send({ status: "occupied", detector_id: "det-1" })
      .expect(201);

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(receivedInRoom).toHaveLength(1);
    expect(receivedInRoom[0]).toMatchObject({
      lot_id: lot.lot_id,
      zone_id: zoneId,
      slot_id: expect.any(String),
      status: "occupied",
      detector_id: "det-1",
    });
    expect(receivedOther).toHaveLength(0);

    clientInRoom.close();
    clientNotInRoom.close();
  });
});
