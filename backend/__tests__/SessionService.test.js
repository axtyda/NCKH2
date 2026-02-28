const { ApiError } = require("../middleware/errorHandler");

jest.mock("../models/User", () => ({
  findOne: jest.fn(),
}));

jest.mock("../models/GuestCard", () => ({
  findOne: jest.fn(),
}));

jest.mock("../models/GuestPayment", () => ({
  findOne: jest.fn(),
}));

jest.mock("../services/configService", () => ({
  get: jest.fn((key) => {
    const env = process.env;
    if (key === "default_guest_user_id") return env.DEFAULT_GUEST_USER_ID;
    if (key === "rate_per_hour") return Number(env.RATE_PER_HOUR) || 0;
    if (key === "max_membership_covered_hours") return Number(env.MAX_MEMBERSHIP_COVERED_HOURS) || 0;
    if (key === "bill_prefer_fixed_when_both") return env.BILL_PREFER_FIXED_WHEN_BOTH !== "false";
    return undefined;
  }),
}));

const User = require("../models/User");
const GuestCard = require("../models/GuestCard");
const GuestPayment = require("../models/GuestPayment");
const SessionService = require("../services/SessionService");

describe("SessionService.resolveUserFromRfid", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.DEFAULT_GUEST_USER_ID;
  });

  test("returns explicit user when user_id is provided and found", async () => {
    User.findOne.mockResolvedValueOnce({ user_id: "U1", membership_plan: {} });

    const user = await SessionService.resolveUserFromRfid("RFID123", {
      user_id: "U1",
    });

    expect(User.findOne).toHaveBeenCalledWith({ user_id: "U1" });
    expect(user.user_id).toBe("U1");
  });

  test("throws ApiError(404) when explicit user_id not found", async () => {
    User.findOne.mockResolvedValueOnce(null);

    await expect(
      SessionService.resolveUserFromRfid("RFID123", { user_id: "MISSING" })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test("resolves guest via GuestCard and DEFAULT_GUEST_USER_ID", async () => {
    GuestCard.findOne.mockResolvedValueOnce({
      card_id: "RFID-GUEST",
      status: "active",
    });
    process.env.DEFAULT_GUEST_USER_ID = "GUEST1";
    User.findOne.mockResolvedValueOnce({ user_id: "GUEST1" });

    const user = await SessionService.resolveUserFromRfid("RFID-GUEST");

    expect(GuestCard.findOne).toHaveBeenCalledWith({
      card_id: "RFID-GUEST",
      status: "active",
    });
    expect(User.findOne).toHaveBeenCalledWith({ user_id: "GUEST1" });
    expect(user.user_id).toBe("GUEST1");
  });

  test("throws ApiError(400) when guest card used but DEFAULT_GUEST_USER_ID is not configured", async () => {
    GuestCard.findOne.mockResolvedValueOnce({
      card_id: "RFID-GUEST",
      status: "active",
    });

    await expect(
      SessionService.resolveUserFromRfid("RFID-GUEST")
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("throws ApiError(400) when member RFID is not active", async () => {
    GuestCard.findOne.mockResolvedValueOnce(null);
    User.findOne.mockResolvedValueOnce({
      user_id: "U2",
      membership_plan: { status: "no" },
    });

    await expect(
      SessionService.resolveUserFromRfid("RFID-MEMBER")
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("resolves active member RFID with active membership", async () => {
    GuestCard.findOne.mockResolvedValueOnce(null);
    User.findOne.mockResolvedValueOnce({
      user_id: "MEM1",
      membership_plan: { status: "yes" },
    });

    const user = await SessionService.resolveUserFromRfid(
      "RFID-MEMBER-ACTIVE"
    );

    expect(GuestCard.findOne).toHaveBeenCalledWith({
      card_id: "RFID-MEMBER-ACTIVE",
      status: "active",
    });
    expect(User.findOne).toHaveBeenCalledWith({
      rfid_cards: "RFID-MEMBER-ACTIVE",
    });
    expect(user.user_id).toBe("MEM1");
  });

  test("throws ApiError(400) when RFID is unknown (no GuestCard, no member)", async () => {
    GuestCard.findOne.mockResolvedValueOnce(null);
    User.findOne.mockResolvedValueOnce(null);

    await expect(
      SessionService.resolveUserFromRfid("RFID-UNKNOWN")
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Unknown RFID card",
    });
  });
});

describe("SessionService.computeGuestBill", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.RATE_PER_HOUR;
    delete process.env.MAX_MEMBERSHIP_COVERED_HOURS;
  });

  test("returns zero amount and requirePayment=false when membership_covered_at_entry is true and duration is under cap or cap disabled", async () => {
    const session = {
      start_time: new Date(Date.now() - 2 * 60 * 60 * 1000),
      membership_covered_at_entry: true,
      bill: { currency: "VND" },
    };

    const result = await SessionService.computeGuestBill(session, {});

    expect(result).toMatchObject({
      computedAmount: 0,
      currency: "VND",
      requirePayment: false,
      amountSource: "membership",
    });
    expect(User.findOne).not.toHaveBeenCalled();
  });

  test("uses current membership when not covered at entry and duration is under cap or cap disabled", async () => {
    const session = {
      user_id: "U1",
      start_time: new Date(Date.now() - 2 * 60 * 60 * 1000),
      membership_covered_at_entry: false,
      bill: { currency: "VND" },
    };
    User.findOne.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue({
        membership_plan: { status: "yes" },
      }),
    });

    const result = await SessionService.computeGuestBill(session, {});

    expect(User.findOne).toHaveBeenCalledWith({ user_id: "U1" });
    expect(result).toMatchObject({
      computedAmount: 0,
      currency: "VND",
      requirePayment: false,
      amountSource: "membership",
    });
  });

  test("returns provided fixed amount for guest when amount >= 0 and marks source as fixed", async () => {
    const session = {
      user_id: "U2",
      start_time: new Date(Date.now() - 60 * 60 * 1000),
      membership_covered_at_entry: false,
      bill: { currency: "VND" },
    };
    User.findOne.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue({
        membership_plan: { status: "no" },
      }),
    });

    const result = await SessionService.computeGuestBill(session, {
      amount: 50000,
    });

    expect(result).toEqual({
      computedAmount: 50000,
      currency: "VND",
      requirePayment: true,
      amountSource: "fixed",
      ratePerHourUsed: undefined,
    });
  });

  test("computes amount from rate_per_hour and duration when no fixed amount provided and returns hourly metadata", async () => {
    const threeAndHalfHoursAgo = new Date(
      Date.now() - 3.5 * 60 * 60 * 1000
    );
    const session = {
      user_id: "U3",
      start_time: threeAndHalfHoursAgo,
      membership_covered_at_entry: false,
      bill: { currency: "VND" },
    };
    User.findOne.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue({
        membership_plan: { status: "no" },
      }),
    });

    const result = await SessionService.computeGuestBill(session, {
      rate_per_hour: 10000,
      endTime: new Date(),
    });

    // 3.5h rounds up to 4 hours
    expect(result.computedAmount).toBe(40000);
    expect(result.currency).toBe("VND");
    expect(result.requirePayment).toBe(true);
    expect(result.amountSource).toBe("hourly");
    expect(result.ratePerHourUsed).toBe(10000);
  });

  test("applies MAX_MEMBERSHIP_COVERED_HOURS cap and charges when duration exceeds cap", async () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const session = {
      user_id: "U_CAP",
      start_time: threeHoursAgo,
      membership_covered_at_entry: true,
      bill: { currency: "VND" },
    };

    // Set cap to 2 hours so 3h stay is over the limit
    process.env.MAX_MEMBERSHIP_COVERED_HOURS = "2";

    // Even though membership is active, duration over cap should require payment
    User.findOne.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue({
        membership_plan: { status: "yes" },
      }),
    });

    const result = await SessionService.computeGuestBill(session, {
      rate_per_hour: 10000,
      endTime: new Date(),
    });

    // 3h rounds up to 3 hours
    expect(result.computedAmount).toBe(30000);
    expect(result.currency).toBe("VND");
    expect(result.requirePayment).toBe(true);
  });
});

