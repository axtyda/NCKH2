/**
 * Unit tests for slotAssignmentService.
 * Uses real DB (connectDB) for assignSlot; mocks not used to exercise full Lot.updateOne flow.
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

async function createLot(overrides = {}) {
  const lot = new Lot({
    lot_id: `LOT-SVC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    lotName: "Service Test Lot",
    address: "Test",
    capacity: 10,
    zones: [
      {
        zone_id: "Z1",
        zoneName: "Zone 1",
        floor: 1,
        totalSpace: 4,
        mapLayout: {
          row: 2,
          column: 2,
          layoutData: [],
          slots: [
            { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            { slotNumber: "3", slot_id: "SLOT-3", slot_type: "disabled", status: "available", position: { row: 2, column: 1 }, isOccupied: false },
            { slotNumber: "4", slot_id: "SLOT-4", slot_type: "electric", status: "available", position: { row: 2, column: 2 }, isOccupied: false },
          ],
        },
        gates: [],
        lastUpdated: new Date(),
      },
    ],
    ...overrides,
  });
  await lot.save();
  return lot;
}

describe("slotAssignmentService.assignSlot", () => {
  test("returns null when lot does not exist", async () => {
    const result = await slotAssignmentService.assignSlot("INVALID-LOT-999", {});
    expect(result).toBeNull();
  });

  test("returns null when no slots available", async () => {
    const lot = await createLot({
      zones: [
        {
          zone_id: "Z-EMPTY",
          zoneName: "Empty",
          floor: 1,
          totalSpace: 2,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              { slotNumber: "1", slot_type: "regular", status: "unavailable", position: { row: 1, column: 1 }, isOccupied: true },
              { slotNumber: "2", slot_type: "regular", status: "unavailable", position: { row: 1, column: 2 }, isOccupied: true },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const result = await slotAssignmentService.assignSlot(lot.lot_id, {});
    expect(result).toBeNull();
  });

  test("returns assigned slot with reserved_until when slots available", async () => {
    const lot = await createLot();
    const result = await slotAssignmentService.assignSlot(lot.lot_id, {});

    expect(result).toBeDefined();
    expect(result).toMatchObject({
      slot_id: expect.any(String),
      slot_number: expect.any(String),
      zone_id: "Z1",
      zone_name: "Zone 1",
      floor: 1,
      slot_type: expect.any(String),
    });
    expect(result.reserved_until).toBeDefined();
    expect(new Date(result.reserved_until).getTime()).toBeGreaterThan(Date.now());
  });

  test("preferred_slot_type filters candidates correctly", async () => {
    const lot = await createLot();
    const result = await slotAssignmentService.assignSlot(lot.lot_id, { preferred_slot_type: "disabled" });

    expect(result).toBeDefined();
    expect(result.slot_type).toBe("disabled");
    expect(result.slot_number).toBe("3");
  });

  test("zone_id filter restricts to specified zone", async () => {
    const lot = await createLot({
      zones: [
        {
          zone_id: "Z-A",
          zoneName: "Zone A",
          floor: 1,
          totalSpace: 1,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              { slotNumber: "1", slot_id: "SLOT-A1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
        {
          zone_id: "Z-B",
          zoneName: "Zone B",
          floor: 2,
          totalSpace: 1,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              { slotNumber: "2", slot_id: "SLOT-B1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const result = await slotAssignmentService.assignSlot(lot.lot_id, { zone_id: "Z-B" });
    expect(result).toBeDefined();
    expect(result.zone_id).toBe("Z-B");
    expect(result.slot_id).toBe("SLOT-B1");
  });

  test("reserved_until expired slots are treated as available", async () => {
    const past = new Date(Date.now() - 60000);
    const lot = await createLot({
      zones: [
        {
          zone_id: "Z1",
          zoneName: "Zone 1",
          floor: 1,
          totalSpace: 1,
          mapLayout: {
            row: 1,
            column: 1,
            layoutData: [],
            slots: [
              {
                slotNumber: "1",
                slot_id: "SLOT-EXP",
                slot_type: "regular",
                status: "reserved",
                reserved_until: past,
                position: { row: 1, column: 1 },
                isOccupied: false,
              },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const result = await slotAssignmentService.assignSlot(lot.lot_id, {});
    expect(result).toBeDefined();
    expect(result.slot_id).toBe("SLOT-EXP");
    expect(result.reserved_until).toBeDefined();
  });

  test("isOccupied slots are excluded from candidates", async () => {
    const lot = await createLot({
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
              { slotNumber: "1", slot_id: "SLOT-1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: true },
              { slotNumber: "2", slot_id: "SLOT-2", slot_type: "regular", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            ],
          },
          gates: [],
          lastUpdated: new Date(),
        },
      ],
    });

    const result = await slotAssignmentService.assignSlot(lot.lot_id, {});
    expect(result).toBeDefined();
    expect(result.slot_id).toBe("SLOT-2");
  });
});

describe("slotAssignmentService.isSlotAvailable", () => {
  test("exports isSlotAvailable", () => {
    expect(typeof slotAssignmentService.isSlotAvailable).toBe("function");
    expect(slotAssignmentService.isSlotAvailable({ isOccupied: false, status: "available" })).toBe(true);
    expect(slotAssignmentService.isSlotAvailable({ isOccupied: true })).toBe(false);
  });
});

describe("slotAssignmentService.RESERVATION_TTL_MINUTES", () => {
  test("exports RESERVATION_TTL_MINUTES as positive number", () => {
    expect(typeof slotAssignmentService.RESERVATION_TTL_MINUTES).toBe("number");
    expect(slotAssignmentService.RESERVATION_TTL_MINUTES).toBeGreaterThan(0);
  });
});
