const { createZone } = require("../controllers/ZoneController");
const Lot = require("../models/Lot");

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe("ZoneController.createZone validation", () => {
  test("returns 400 when floor is non-numeric string", async () => {
    const req = {
      params: { lot_id: "LOT_TEST" },
      body: { zoneName: "Bad Floor Zone", floor: "abc" },
    };
    const res = createMockRes();

    await createZone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Invalid floor: must be an integer number",
      })
    );
  });

  test("returns 400 when floorIntent is not allowed", async () => {
    const req = {
      params: { lot_id: "LOT_TEST" },
      body: { zoneName: "Bad Intent Zone", floorIntent: "not-allowed" },
    };
    const res = createMockRes();

    await createZone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Invalid floorIntent"),
      })
    );
  });

  test("passes validation for valid floor and floorIntent and reaches Lot.findOne", async () => {
    const req = {
      params: { lot_id: "LOT_TEST" },
      body: { zoneName: "Valid Zone", floor: 2, floorIntent: "auto-next-upper" },
    };
    const res = createMockRes();

    const findOneSpy = jest
      .spyOn(Lot, "findOne")
      .mockResolvedValue(null); // force 404 after validation

    await createZone(req, res);

    expect(findOneSpy).toHaveBeenCalledWith({ lot_id: "LOT_TEST" });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Lot not found" })
    );

    findOneSpy.mockRestore();
  });
});

