/**
 * Unit tests for occupancyService.reportOccupancy.
 * Mocks Lot, SlotOccupancyHistory, and lotHelpers.
 */
const Lot = require("../models/Lot");
const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");
const { resolveLotZoneSlot, effectiveZoneId, effectiveSlotId } = require("../lib/lotHelpers");

jest.mock("../models/Lot", () => ({ updateOne: jest.fn() }));
jest.mock("../models/SlotOccupancyHistory", () => {
  const mockSave = jest.fn().mockResolvedValue(undefined);
  const MockModel = jest.fn(function (doc) {
    this._id = "mock-history-id";
    Object.assign(this, { detected_at: new Date(), ...doc });
    this.save = mockSave;
    return this;
  });
  MockModel.mockSave = mockSave;
  return MockModel;
});
jest.mock("../lib/lotHelpers", () => ({
  resolveLotZoneSlot: jest.fn(),
  effectiveZoneId: jest.fn((z) => (z && (z.zone_id || z.zoneID)) || "Z1"),
  effectiveSlotId: jest.fn((s) => (s && (s.slot_id || s.slotNumber)) || "S1"),
}));

const occupancyService = require("../services/occupancyService");

describe("occupancyService.reportOccupancy", () => {
  const mockLot = { lot_id: "LOT1", zones: [] };
  const mockZone = { zone_id: "Z1", zoneID: "Z1" };
  const mockSlot = { slot_id: "S1", slotNumber: "S1" };

  beforeEach(() => {
    jest.clearAllMocks();
    resolveLotZoneSlot.mockResolvedValue({
      lot: mockLot,
      zone: mockZone,
      slot: mockSlot,
    });
    effectiveZoneId.mockReturnValue("Z1");
    effectiveSlotId.mockReturnValue("S1");
    Lot.updateOne.mockResolvedValue({ modifiedCount: 1 });
  });

  test("creates history and updates slot when status is occupied", async () => {
    const result = await occupancyService.reportOccupancy(
      "LOT1",
      "Z1",
      "S1",
      { status: "occupied" },
      null
    );

    expect(SlotOccupancyHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        slot_id: "S1",
        lot_id: "LOT1",
        zone_id: "Z1",
        status: "occupied",
        session_id: null,
      })
    );
    expect(SlotOccupancyHistory.mock.results[0].value.save).toHaveBeenCalled();

    expect(Lot.updateOne).toHaveBeenCalledWith(
      { lot_id: "LOT1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          "zones.$[z].mapLayout.slots.$[s].isOccupied": true,
          "zones.$[z].mapLayout.slots.$[s].status": "unavailable",
        }),
      }),
      expect.any(Object)
    );

    expect(result).toMatchObject({
      slot_id: "S1",
      zone_id: "Z1",
      lot_id: "LOT1",
      status: "occupied",
    });
    expect(result.record).toBeDefined();
    expect(result.detected_at).toBeInstanceOf(Date);
  });

  test("creates history and updates slot when status is vacant", async () => {
    const result = await occupancyService.reportOccupancy(
      "LOT1",
      "Z1",
      "S1",
      { status: "vacant" },
      null
    );

    expect(SlotOccupancyHistory).toHaveBeenCalledWith(
      expect.objectContaining({ status: "vacant" })
    );
    expect(Lot.updateOne).toHaveBeenCalledWith(
      { lot_id: "LOT1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          "zones.$[z].mapLayout.slots.$[s].isOccupied": false,
          "zones.$[z].mapLayout.slots.$[s].status": "available",
        }),
      }),
      expect.any(Object)
    );
    expect(result.status).toBe("vacant");
  });

  test("treats non-occupied status as vacant", async () => {
    const result = await occupancyService.reportOccupancy(
      "LOT1",
      "Z1",
      "S1",
      { status: "unknown" },
      null
    );

    expect(SlotOccupancyHistory).toHaveBeenCalledWith(
      expect.objectContaining({ status: "vacant" })
    );
    expect(result.status).toBe("vacant");
  });

  test("stores optional sensor_id, detector_id, session_id, detection_confidence", async () => {
    await occupancyService.reportOccupancy("LOT1", "Z1", "S1", {
      status: "occupied",
      sensor_id: "detector-iot-1",
      detector_id: "det-1",
      session_id: "SES123",
      detection_confidence: 0.95,
    });

    expect(SlotOccupancyHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        detector_id: "det-1",
        sensor_id: "detector-iot-1",
        session_id: "SES123",
        detection_confidence: 0.95,
      })
    );
  });

  test("uses sensor_id when detector_id missing", async () => {
    await occupancyService.reportOccupancy("LOT1", "Z1", "S1", {
      status: "occupied",
      sensor_id: "sensor-01",
    });

    expect(SlotOccupancyHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        detector_id: "sensor-01",
        sensor_id: "sensor-01",
      })
    );
  });

  test("emits slot_occupancy to lot room when io is provided", async () => {
    const roomEmit = jest.fn();
    const io = { to: jest.fn().mockReturnValue({ emit: roomEmit }) };

    await occupancyService.reportOccupancy(
      "LOT1",
      "Z1",
      "S1",
      { status: "occupied", detector_id: "det-1" },
      io
    );

    expect(io.to).toHaveBeenCalledWith("lot:LOT1");
    expect(roomEmit).toHaveBeenCalledWith(
      "slot_occupancy",
      expect.objectContaining({
        lot_id: "LOT1",
        zone_id: "Z1",
        slot_id: "S1",
        status: "occupied",
        detector_id: "det-1",
      })
    );
  });

  test("does not emit when io is null", async () => {
    const io = { emit: jest.fn() };

    await occupancyService.reportOccupancy(
      "LOT1",
      "Z1",
      "S1",
      { status: "occupied" },
      null
    );

    expect(io.emit).not.toHaveBeenCalled();
  });

  test("throws Lot not found when lot is null", async () => {
    resolveLotZoneSlot.mockResolvedValue({
      lot: null,
      zone: null,
      slot: null,
    });

    await expect(
      occupancyService.reportOccupancy("LOT_MISSING", "Z1", "S1", { status: "occupied" })
    ).rejects.toThrow("Lot not found");

    expect(SlotOccupancyHistory).not.toHaveBeenCalled();
    expect(Lot.updateOne).not.toHaveBeenCalled();
  });

  test("throws Zone not found when zone is null", async () => {
    resolveLotZoneSlot.mockResolvedValue({
      lot: mockLot,
      zone: null,
      slot: null,
    });

    await expect(
      occupancyService.reportOccupancy("LOT1", "Z_MISSING", "S1", { status: "occupied" })
    ).rejects.toThrow("Zone not found");

    expect(SlotOccupancyHistory).not.toHaveBeenCalled();
    expect(Lot.updateOne).not.toHaveBeenCalled();
  });

  test("throws Slot not found when slot is null", async () => {
    resolveLotZoneSlot.mockResolvedValue({
      lot: mockLot,
      zone: mockZone,
      slot: null,
    });

    await expect(
      occupancyService.reportOccupancy("LOT1", "Z1", "S_MISSING", { status: "occupied" })
    ).rejects.toThrow("Slot not found");

    expect(SlotOccupancyHistory).not.toHaveBeenCalled();
    expect(Lot.updateOne).not.toHaveBeenCalled();
  });
});
