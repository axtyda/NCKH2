/**
 * Occupancy service: shared logic for reporting slot occupancy.
 * Used by both OccupancyController (REST API) and mqttService (IoT devices via MQTT).
 *
 * Ensures slot updates (history, Lot embedded slot, Socket.IO) happen consistently
 * whether the report comes from REST or MQTT (e.g. detector-iot-1 paired with Slot 1).
 */
const SlotOccupancyHistory = require('../models/SlotOccupancyHistory');
const Lot = require('../models/Lot');
const {
  resolveLotZoneSlot,
  effectiveZoneId,
  effectiveSlotId,
} = require('../lib/lotHelpers');
const { slotArrayFilters } = require('../lib/lotConcurrency');

/**
 * Report slot occupancy. Creates history record, updates Lot slot (isOccupied, status), emits Socket.IO.
 *
 * @param {string} lot_id - Lot ID
 * @param {string} zone_id - Zone ID
 * @param {string} slot_id - Slot ID (from topic or params; must match slot in Lot)
 * @param {Object} options - Occupancy details
 * @param {string} [options.status] - 'occupied' or 'vacant'
 * @param {number} [options.detection_confidence]
 * @param {string} [options.sensor_id] - IoT device/sensor ID (e.g. detector-iot-1)
 * @param {string} [options.detector_id] - Alias for sensor_id
 * @param {string} [options.session_id] - Optional session for correlation
 * @param {import('socket.io').Server} [io] - Socket.IO instance for slot_occupancy emit
 * @returns {Promise<{ record: import('mongoose').Document, slot_id: string, zone_id: string, lot_id: string, status: string, detected_at: Date }>}
 * @throws {Error} When lot/zone/slot not found (caller should map to 404)
 */
async function reportOccupancy(lot_id, zone_id, slot_id, options = {}, io = null) {
  const {
    status,
    detection_confidence,
    sensor_id,
    detector_id,
    session_id,
  } = options;

  const { lot, zone, slot } = await resolveLotZoneSlot(lot_id, zone_id, slot_id);
  if (!lot) throw new Error('Lot not found');
  if (!zone) throw new Error('Zone not found');
  if (!slot) throw new Error('Slot not found');

  const resolvedSlotId = effectiveSlotId(slot);
  const resolvedZoneId = effectiveZoneId(zone);

  const newStatus = status === 'occupied' ? 'occupied' : 'vacant';
  const record = new SlotOccupancyHistory({
    slot_id: resolvedSlotId,
    lot_id: lot.lot_id,
    zone_id: resolvedZoneId,
    session_id: session_id || null,
    status: newStatus,
    detected_at: new Date(),
    detector_id: detector_id || sensor_id,
    sensor_id: sensor_id || detector_id,
    detection_confidence:
      typeof detection_confidence === 'number' ? detection_confidence : undefined,
  });
  await record.save();

  const isOccupied = newStatus === 'occupied';
  const slotStatus = isOccupied ? 'unavailable' : 'available';

  await Lot.updateOne(
    { lot_id },
    {
      $set: {
        'zones.$[z].mapLayout.slots.$[s].isOccupied': isOccupied,
        'zones.$[z].mapLayout.slots.$[s].status': slotStatus,
        'zones.$[z].lastUpdated': new Date(),
      },
    },
    { arrayFilters: slotArrayFilters(zone_id, slot_id) }
  );

  if (io) {
    io.to('lot:' + lot_id).emit('slot_occupancy', {
      lot_id,
      zone_id: resolvedZoneId,
      slot_id: resolvedSlotId,
      status: newStatus,
      detected_at: record.detected_at,
      detector_id: record.detector_id,
      detection_confidence: record.detection_confidence,
    });
  }

  return {
    record,
    slot_id: resolvedSlotId,
    zone_id: resolvedZoneId,
    lot_id: lot.lot_id,
    status: newStatus,
    detected_at: record.detected_at,
  };
}

module.exports = {
  reportOccupancy,
};
