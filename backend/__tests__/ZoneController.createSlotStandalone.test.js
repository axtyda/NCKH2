jest.mock("../lib/lotConcurrency", () => ({
  saveLotWithRetry: jest.fn().mockResolvedValue(undefined),
  ConcurrentModificationError: class ConcurrentModificationError extends Error {
    constructor(m) {
      super(m);
      this.name = "ConcurrentModificationError";
    }
  },
  slotArrayFilters: jest.fn(),
}));

jest.mock("../lib/auditLog", () => ({
  record: jest.fn().mockResolvedValue(undefined),
}));

const { createSlotStandalone } = require("../controllers/ZoneController");
const Lot = require("../models/Lot");

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe("ZoneController.createSlotStandalone", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("returns 400 when slotNumber is missing", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { position: { x: 0, y: 0 } },
    };
    const res = createMockRes();

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "slotNumber is required" })
    );
  });

  test("returns 400 when slotNumber is empty string after trim", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "   ", position: { x: 0, y: 0 } },
    };
    const res = createMockRes();

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "slotNumber is required" })
    );
  });

  test("returns 400 when position is missing", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "1" },
    };
    const res = createMockRes();

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("position is required"),
      })
    );
  });

  test("returns 400 when slotNumber exceeds max length (64)", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "1".repeat(65), position: { x: 0, y: 0 } },
    };
    const res = createMockRes();

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringMatching(/slotNumber.*at most 64/),
      })
    );
  });

  test("returns 409 when lot is archived", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "1", position: { x: 0, y: 0 } },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue({
      lot_id: "LOT1",
      status: "archived",
      capacity: 10,
      zones: [{ zone_id: "Z1", mapLayout: { slots: [] } }],
    });

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Lot is archived and cannot be modified" })
    );
    Lot.findOne.mockRestore();
  });

  test("returns 400 when slot_type is invalid", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "1", position: { x: 0, y: 0 }, slot_type: "invalid" },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue({
      lot_id: "LOT1",
      status: "active",
      capacity: 10,
      zones: [{ zone_id: "Z1", mapLayout: { slots: [] } }],
    });

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("slot_type"),
      })
    );
    Lot.findOne.mockRestore();
  });

  test("returns 404 when lot not found", async () => {
    const req = {
      params: { lot_id: "LOT_MISSING", zone_id: "Z1" },
      body: { slotNumber: "1", position: { x: 0, y: 0 } },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue(null);

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Lot not found" })
    );
    Lot.findOne.mockRestore();
  });

  test("returns 404 when zone not found in lot", async () => {
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z_MISSING" },
      body: { slotNumber: "1", position: { x: 0, y: 0 } },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue({
      lot_id: "LOT1",
      status: "active",
      capacity: 10,
      zones: [{ zone_id: "Z1", mapLayout: { slots: [] } }],
    });

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Zone not found" })
    );
    Lot.findOne.mockRestore();
  });

  test("returns 400 when canAddSlotToZone returns capacity reached", async () => {
    const zone = { zone_id: "Z1", mapLayout: { slots: [{ position: { row: 0, column: 0 } }] } };
    const lot = {
      lot_id: "LOT1",
      status: "active",
      capacity: 1,
      zones: [zone],
    };
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "2", position: { x: 1, y: 1 } },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue(lot);

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Lot capacity reached" })
    );
    Lot.findOne.mockRestore();
  });

  test("returns 201 and created slot on success", async () => {
    const zone = {
      zone_id: "Z1",
      mapLayout: { row: 2, column: 2, layoutData: [], slots: [] },
    };
    const lot = {
      lot_id: "LOT1",
      status: "active",
      capacity: 10,
      zones: [zone],
    };
    const req = {
      params: { lot_id: "LOT1", zone_id: "Z1" },
      body: { slotNumber: "1", position: { x: 0, y: 0 } },
    };
    const res = createMockRes();
    jest.spyOn(Lot, "findOne").mockResolvedValue(lot);

    await createSlotStandalone(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Slot created",
        data: expect.objectContaining({
          slotNumber: "1",
          slot_type: "regular",
          status: "available",
          isOccupied: false,
          position: { row: 0, column: 0 },
          slot_id: expect.any(String),
          zone_id: "Z1",
        }),
      })
    );
    Lot.findOne.mockRestore();
  });
});
