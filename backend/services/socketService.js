/**
 * WebSocket (Socket.io) server for real-time updates:
 * - slot_occupancy
 * - device_control
 * - device_status
 * - kiosk_override
 * - mqtt_message (when MQTT is enabled)
 */

function attachSocket(server) {
  const socketIo = require("socket.io")(server, {
    cors: { origin: "*" },
    path: "/socket.io",
  });

  socketIo.on("connection", (socket) => {
    console.log("Client connected:", socket.id);
    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
    // Optional: join rooms by lot_id for scoped broadcast
    socket.on("subscribe_lot", (lot_id) => {
      if (lot_id) socket.join(`lot:${lot_id}`);
    });
    socket.on("subscribe_kiosk", (kiosk_id) => {
      if (kiosk_id) socket.join(`kiosk:${kiosk_id}`);
    });
  });

  return socketIo;
}

module.exports = { attachSocket };
