/**
 * Unit tests: memberHistoryGuard OR rule (active membership or RFID).
 */
const memberHistoryGuard = require("../middleware/memberHistoryGuard");
const User = require("../models/User");

jest.mock("../models/User");

function mockReq(overrides = {}) {
  return {
    user: { id: "U-TEST", role: "user", ...overrides.user },
    ...overrides,
  };
}

function mockRes() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
}

describe("memberHistoryGuard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("allows admin without loading user", async () => {
    const req = mockReq({ user: { id: "admin-1", role: "admin" } });
    const res = mockRes();
    const next = jest.fn();
    await memberHistoryGuard(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(User.findOne).not.toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test("allows kiosk without loading user", async () => {
    const req = mockReq({ user: { id: "k1", role: "kiosk" } });
    const res = mockRes();
    const next = jest.fn();
    await memberHistoryGuard(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(User.findOne).not.toHaveBeenCalled();
  });

  test("allows active membership even with no RFID", async () => {
    User.findOne.mockReturnValue({
      lean: () =>
        Promise.resolve({
          user_id: "U-TEST",
          membership_plan: {
            status: "yes",
            start_date: new Date("2020-01-01"),
            end_date: new Date("2035-01-01"),
          },
          rfid_cards: [],
        }),
    });
    const req = mockReq();
    const res = mockRes();
    const next = jest.fn();
    await memberHistoryGuard(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test("allows expired membership when user still has RFID", async () => {
    User.findOne.mockReturnValue({
      lean: () =>
        Promise.resolve({
          user_id: "U-TEST",
          membership_plan: {
            status: "no",
          },
          rfid_cards: ["RFID-KEEP-001"],
        }),
    });
    const req = mockReq();
    const res = mockRes();
    const next = jest.fn();
    await memberHistoryGuard(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test("403 when no active membership and no RFID", async () => {
    User.findOne.mockReturnValue({
      lean: () =>
        Promise.resolve({
          user_id: "U-TEST",
          membership_plan: { status: "no" },
          rfid_cards: [],
        }),
    });
    const req = mockReq();
    const res = mockRes();
    const next = jest.fn();
    await memberHistoryGuard(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: "MEMBERSHIP_REQUIRED_FOR_HISTORY" }),
    );
  });
});
