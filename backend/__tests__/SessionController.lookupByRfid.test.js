/**
 * Unit tests for SessionController.lookupByRfid.
 * Mocks SessionService; integration tests cover full DB path.
 */
const { ApiError } = require("../middleware/errorHandler");

jest.mock("../services/SessionService");
jest.mock("../models/Session", () => ({
  find: jest.fn(() => ({
    select: jest.fn(() => ({
      lean: jest.fn().mockResolvedValue([]),
    })),
  })),
}));
jest.mock("../models/User", () => ({ find: jest.fn(), findOne: jest.fn() }));
jest.mock("../models/Lot", () => ({ find: jest.fn() }));

const SessionService = require("../services/SessionService");
const Session = require("../models/Session");
const { lookupByRfid } = require("../controllers/SessionController");

function mockRequest(query = {}, id = "unit-req-id") {
  return {
    id,
    method: "GET",
    path: "/api/sessions/lookup-by-rfid",
    originalUrl: "/api/sessions/lookup-by-rfid",
    query,
  };
}

function mockResponse() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe("SessionController.lookupByRfid", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Session.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      }),
    });
  });

  test("missing rfid returns 400 with message", async () => {
    const req = mockRequest({});
    const res = mockResponse();
    const next = jest.fn();

    await lookupByRfid(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "rfid query required" });
    expect(SessionService.resolveUserFromRfid).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  test("empty/whitespace rfid returns 400", async () => {
    const req = mockRequest({ rfid: "   " });
    const res = mockResponse();
    const next = jest.fn();

    await lookupByRfid(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "rfid query required" });
    expect(SessionService.resolveUserFromRfid).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  test("unknown RFID returns 200 with empty data (no enumeration)", async () => {
    SessionService.resolveUserFromRfid.mockRejectedValueOnce(
      new ApiError(400, "Unknown RFID card")
    );

    const req = mockRequest({ rfid: "UNKNOWN" });
    const res = mockResponse();
    const next = jest.fn();

    await lookupByRfid(req, res, next);

    expect(SessionService.resolveUserFromRfid).toHaveBeenCalledWith("UNKNOWN");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "No ongoing session for this RFID",
      data: [],
    });
    expect(next).not.toHaveBeenCalled();
  });

  test("valid RFID with no sessions returns 200 and empty data", async () => {
    SessionService.resolveUserFromRfid.mockResolvedValueOnce({
      user_id: "GUEST1",
    });
    Session.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      }),
    });

    const req = mockRequest({ rfid: "CARD-GUEST-001" });
    const res = mockResponse();
    const next = jest.fn();

    await lookupByRfid(req, res, next);

    expect(SessionService.resolveUserFromRfid).toHaveBeenCalledWith(
      "CARD-GUEST-001"
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "No ongoing session for this RFID",
      data: expect.any(Array),
    });
    expect(res.json.mock.calls[0][0].data).toHaveLength(0);
    expect(next).not.toHaveBeenCalled();
  });
});
