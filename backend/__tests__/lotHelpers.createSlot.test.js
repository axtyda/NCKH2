const { normalizeSlotPosition, canAddSlotToZone } = require("../lib/lotHelpers");

describe("normalizeSlotPosition", () => {
  test("returns { row, column } when body.position is { row, column } integers", () => {
    expect(normalizeSlotPosition({ position: { row: 2, column: 3 } })).toEqual({
      row: 2,
      column: 3,
    });
  });

  test("maps body.position { x, y } to { row: y, column: x }", () => {
    expect(normalizeSlotPosition({ position: { x: 5, y: 10 } })).toEqual({
      row: 10,
      column: 5,
    });
  });

  test("returns null when body is missing", () => {
    expect(normalizeSlotPosition(null)).toBeNull();
    expect(normalizeSlotPosition(undefined)).toBeNull();
  });

  test("returns null when position is missing", () => {
    expect(normalizeSlotPosition({})).toBeNull();
    expect(normalizeSlotPosition({ position: undefined })).toBeNull();
  });

  test("returns null when position has non-integer numbers", () => {
    expect(normalizeSlotPosition({ position: { row: 1.5, column: 2 } })).toBeNull();
    expect(normalizeSlotPosition({ position: { x: 1, y: 2.3 } })).toBeNull();
  });

  test("returns null when position has non-numeric values", () => {
    expect(normalizeSlotPosition({ position: { row: "1", column: 2 } })).toBeNull();
    expect(normalizeSlotPosition({ position: { x: 1, y: "2" } })).toBeNull();
  });
});

describe("canAddSlotToZone", () => {
  function makeLot(opts = {}) {
    const { capacity = 10, zones = [] } = opts;
    return { capacity, zones };
  }

  function makeZone(slots = []) {
    return {
      zone_id: "Z1",
      mapLayout: { slots },
    };
  }

  test("returns ok: false when lot is null", () => {
    const zone = makeZone([]);
    expect(canAddSlotToZone(null, zone, { row: 0, column: 0 })).toEqual({
      ok: false,
      reason: "Lot or zone not found",
    });
  });

  test("returns ok: false when zone is null", () => {
    const lot = makeLot();
    expect(canAddSlotToZone(lot, null, { row: 0, column: 0 })).toEqual({
      ok: false,
      reason: "Lot or zone not found",
    });
  });

  test("returns ok: true when zone has no slots and lot has capacity", () => {
    const lot = makeLot({ capacity: 5 });
    const zone = makeZone([]);
    expect(canAddSlotToZone(lot, zone, { row: 0, column: 0 })).toEqual({ ok: true });
  });

  test("returns ok: false when total slots in lot already at capacity", () => {
    const zone = makeZone([
      { position: { row: 0, column: 0 } },
      { position: { row: 1, column: 0 } },
    ]);
    const lot = makeLot({ capacity: 2, zones: [zone] });
    expect(canAddSlotToZone(lot, zone, { row: 2, column: 0 })).toEqual({
      ok: false,
      reason: "Lot capacity reached",
    });
  });

  test("returns ok: true when under capacity and no position conflict", () => {
    const zone = makeZone([{ position: { row: 0, column: 0 } }]);
    const lot = makeLot({ capacity: 5, zones: [zone] });
    expect(canAddSlotToZone(lot, zone, { row: 1, column: 0 })).toEqual({ ok: true });
  });

  test("returns ok: false when same position already exists in zone", () => {
    const zone = makeZone([
      { position: { row: 1, column: 2 } },
    ]);
    const lot = makeLot({ capacity: 10, zones: [zone] });
    expect(canAddSlotToZone(lot, zone, { row: 1, column: 2 })).toEqual({
      ok: false,
      reason: "Slot already exists at this grid position in the zone",
    });
  });

  test("counts slots across all zones toward capacity", () => {
    const z1 = makeZone([{ position: { row: 0, column: 0 } }]);
    const z2 = makeZone([{ position: { row: 0, column: 0 } }]);
    const lot = makeLot({ capacity: 2, zones: [z1, z2] });
    expect(canAddSlotToZone(lot, z2, { row: 1, column: 1 })).toEqual({
      ok: false,
      reason: "Lot capacity reached",
    });
  });
});
