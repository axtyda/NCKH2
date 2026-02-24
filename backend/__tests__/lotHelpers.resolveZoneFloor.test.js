const { resolveZoneFloor } = require("../lib/lotHelpers");

function makeLot(floors) {
  return {
    zones: floors.map((floor, idx) => ({
      zone_id: `ZONE-${idx + 1}`,
      floor,
    })),
  };
}

describe("resolveZoneFloor", () => {
  test("uses explicit body.floor when provided and valid, regardless of floorIntent or existing zones", () => {
    const lot = makeLot([1, 2, 3]);
    const body = { floor: 5, floorIntent: "auto-next-upper" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(5);
  });

  test("no existing zones, no floor, no floorIntent -> defaults to 1", () => {
    const lot = makeLot([]);
    const body = {};

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(1);
  });

  test('existing floors [1,2,3], no floor, floorIntent="auto-next-upper" -> 4', () => {
    const lot = makeLot([1, 2, 3]);
    const body = { floorIntent: "auto-next-upper" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(4);
  });

  test('existing floors [-2,-1,0], no floor, floorIntent="auto-next-lower" -> -3', () => {
    const lot = makeLot([-2, -1, 0]);
    const body = { floorIntent: "auto-next-lower" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(-3);
  });

  test('existing floors [1,3], no floor, floorIntent="auto-next-upper" -> 4 (does not fill gaps)', () => {
    const lot = makeLot([1, 3]);
    const body = { floorIntent: "auto-next-upper" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(4);
  });

  test('no existing floors, floorIntent="auto-next-lower" -> -1', () => {
    const lot = makeLot([]);
    const body = { floorIntent: "auto-next-lower" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(-1);
  });

  test('existing positive floors only [1,3], floorIntent="auto-next-lower" -> -1 (first underground)', () => {
    const lot = makeLot([1, 3]);
    const body = { floorIntent: "auto-next-lower" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(-1);
  });

  test('existing negative floors [-1,-2], floorIntent="auto-next-lower" -> minFloor-1 (-3)', () => {
    const lot = makeLot([-1, -2]);
    const body = { floorIntent: "auto-next-lower" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(-3);
  });

  test("ignores non-numeric floor in existing zones", () => {
    const lot = {
      zones: [
        { floor: "1" },
        { floor: 2 },
      ],
    };
    const body = { floorIntent: "auto-next-upper" };

    const result = resolveZoneFloor(lot, body);

    expect(result).toBe(3);
  });
});

