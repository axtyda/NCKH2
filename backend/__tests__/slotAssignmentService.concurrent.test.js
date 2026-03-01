/**
 * Unit test for slotAssignmentService concurrent behavior.
 * Calls the service directly (no HTTP) to verify atomic update + retry.
 */
const connectDB = require("../mongodb");
const Lot = require("../models/Lot");
const slotAssignmentService = require("../services/slotAssignmentService");

beforeAll(async () => {
  await connectDB();
});

beforeEach(async () => {
  await Lot.deleteMany({});
});

afterAll(async () => {
  await require("mongoose").connection.close();
});

async function createLotWithTwoSlots() {
  const lot = new Lot({
    lot_id: `LOT-CONC-${Date.now()}`,
    lotName: "Concurrent Test",
    address: "Test",
    capacity: 2,
    zones: [
      {
        zone_id: "Z1",
        zoneName: "Zone 1",
        floor: 1,
        totalSpace: 2,
        mapLayout: {
          row: 1,
          column: 1,
          layoutData: [],
          slots: [
            { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
          ],
        },
        gates: [],
        lastUpdated: new Date(),
      },
    ],
  });
  await lot.save();
  return lot;
}

test("two concurrent assignSlot calls return different slots", async () => {
  const lot = await createLotWithTwoSlots();

  const [r1, r2] = await Promise.all([
    slotAssignmentService.assignSlot(lot.lot_id, {}),
    slotAssignmentService.assignSlot(lot.lot_id, {}),
  ]);

  expect(r1).toBeDefined();
  expect(r2).toBeDefined();
  expect(r1.slot_id).not.toBe(r2.slot_id);
});
