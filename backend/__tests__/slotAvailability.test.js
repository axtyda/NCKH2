/**
 * Unit tests for slotAvailability lib: getAvailableSlotsFromLot, isSlotAvailable.
 */
const { getAvailableSlotsFromLot, isSlotAvailable } = require("../lib/slotAvailability");

describe("isSlotAvailable", () => {
  test("returns false when isOccupied is true", () => {
    expect(isSlotAvailable({ isOccupied: true, status: "available" })).toBe(false);
    expect(isSlotAvailable({ isOccupied: true })).toBe(false);
  });

  test("returns true when status is available and not occupied", () => {
    expect(isSlotAvailable({ isOccupied: false, status: "available" })).toBe(true);
    expect(isSlotAvailable({ status: "available" })).toBe(true);
  });

  test("returns true when status is undefined or null (treated as available)", () => {
    expect(isSlotAvailable({ isOccupied: false, status: undefined })).toBe(true);
    expect(isSlotAvailable({ isOccupied: false, status: null })).toBe(true);
    expect(isSlotAvailable({})).toBe(true);
  });

  test("returns false when status is reserved and reserved_until is in future", () => {
    const future = new Date(Date.now() + 60000);
    expect(isSlotAvailable({ isOccupied: false, status: "reserved", reserved_until: future })).toBe(false);
  });

  test("returns true when status is reserved and reserved_until has expired", () => {
    const past = new Date(Date.now() - 60000);
    expect(isSlotAvailable({ isOccupied: false, status: "reserved", reserved_until: past })).toBe(true);
  });

  test("returns true when status is reserved but reserved_until is null/undefined", () => {
    expect(isSlotAvailable({ isOccupied: false, status: "reserved", reserved_until: null })).toBe(true);
    expect(isSlotAvailable({ isOccupied: false, status: "reserved" })).toBe(true);
  });

  test("returns false when status is unavailable", () => {
    expect(isSlotAvailable({ isOccupied: false, status: "unavailable" })).toBe(false);
  });
});

describe("getAvailableSlotsFromLot", () => {
  const mockLot = {
    zones: [
      {
        zone_id: "Z1",
        zoneName: "Zone 1",
        floor: 1,
        mapLayout: {
          slots: [
            { slot_id: "S1", slotNumber: "1", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slot_id: "S2", slotNumber: "2", slot_type: "disabled", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
            { slot_id: "S3", slotNumber: "3", slot_type: "regular", status: "unavailable", position: { row: 2, column: 1 }, isOccupied: true },
            { slot_id: "S4", slotNumber: "4", slot_type: "regular", status: "reserved", reserved_until: new Date(Date.now() - 1000), position: { row: 2, column: 2 }, isOccupied: false },
          ],
        },
      },
      {
        zone_id: "Z2",
        zoneName: "Zone 2",
        floor: 2,
        mapLayout: {
          slots: [
            { slot_id: "S5", slotNumber: "5", slot_type: "regular", status: "available", position: { row: 1, column: 1 }, isOccupied: false },
            { slot_id: "S6", slotNumber: "6", slot_type: "electric", status: "available", position: { row: 1, column: 2 }, isOccupied: false },
          ],
        },
      },
    ],
  };

  test("returns zones when groupByZone is true (default)", () => {
    const result = getAvailableSlotsFromLot(mockLot, {});
    expect(result).toHaveProperty("zones");
    expect(result.zones).toHaveLength(2);
    expect(result.zones[0].zone_id).toBe("Z1");
    expect(result.zones[0].available_count).toBe(3);
    expect(result.zones[0].slots).toHaveLength(3);
    expect(result.zones[0].slots.map((s) => s.slot_id)).toEqual(["S1", "S2", "S4"]);
  });

  test("returns flat slots when groupByZone is false", () => {
    const result = getAvailableSlotsFromLot(mockLot, {}, { groupByZone: false });
    expect(result).toHaveProperty("slots");
    expect(result.slots).toHaveLength(5);
    expect(result.slots.map((s) => s.slot_id)).toEqual(["S1", "S2", "S4", "S5", "S6"]);
  });

  test("filters by zone_id", () => {
    const result = getAvailableSlotsFromLot(mockLot, { zone_id: "Z1" }, { groupByZone: true });
    expect(result.zones).toHaveLength(1);
    expect(result.zones[0].zone_id).toBe("Z1");
    expect(result.zones[0].slots).toHaveLength(3);
  });

  test("filters by floor", () => {
    const result = getAvailableSlotsFromLot(mockLot, { floor: 2 }, { groupByZone: true });
    expect(result.zones).toHaveLength(1);
    expect(result.zones[0].floor).toBe(2);
    expect(result.zones[0].zone_id).toBe("Z2");
    expect(result.zones[0].slots).toHaveLength(2);
  });

  test("filters by slot_type", () => {
    const result = getAvailableSlotsFromLot(mockLot, { slot_type: "disabled" }, { groupByZone: true });
    const zone1 = result.zones.find((z) => z.zone_id === "Z1");
    expect(zone1).toBeDefined();
    expect(zone1.available_count).toBe(1);
    expect(zone1.slots[0].slot_type).toBe("disabled");
  });

  test("handles empty lot", () => {
    const result = getAvailableSlotsFromLot({ zones: [] }, {}, { groupByZone: true });
    expect(result.zones).toEqual([]);
  });

  test("handles lot with no zones property", () => {
    const result = getAvailableSlotsFromLot({}, {}, { groupByZone: true });
    expect(result.zones).toEqual([]);
  });

  test("handles zone with no slots", () => {
    const lot = { zones: [{ zone_id: "Z1", zoneName: "Z1", floor: 1, mapLayout: { slots: [] } }] };
    const result = getAvailableSlotsFromLot(lot, {}, { groupByZone: true });
    expect(result.zones).toHaveLength(1);
    expect(result.zones[0].available_count).toBe(0);
    expect(result.zones[0].slots).toEqual([]);
  });

  test("floor filter with numeric string parses correctly", () => {
    const result = getAvailableSlotsFromLot(mockLot, { floor: "2" }, { groupByZone: true });
    expect(result.zones).toHaveLength(1);
    expect(result.zones[0].floor).toBe(2);
  });
});
