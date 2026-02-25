const mongoose = require("mongoose");
const { errorHandler, ApiError } = require("../middleware/errorHandler");

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.headersSent = false;
  return res;
}

describe("errorHandler", () => {
  test("returns statusCode from ApiError", () => {
    const err = new ApiError(404, "Not found");
    const req = {
      id: "req-1",
      method: "GET",
      path: "/resource",
      headers: {},
    };
    const res = createMockRes();
    const next = jest.fn();

    errorHandler(err, req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Not found" })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test("maps mongoose ValidationError to 400", () => {
    const err = new mongoose.Error.ValidationError();
    err.message = "invalid";
    const req = {
      id: "req-2",
      method: "POST",
      path: "/sessions",
      headers: {},
    };
    const res = createMockRes();
    const next = jest.fn();

    errorHandler(err, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  test("falls back to 500 for generic Error", () => {
    const err = new Error("boom");
    const req = {
      id: "req-3",
      method: "GET",
      path: "/sessions",
      headers: {},
    };
    const res = createMockRes();
    const next = jest.fn();

    errorHandler(err, req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  test("delegates to next when headers already sent", () => {
    const err = new Error("after send");
    const req = {
      id: "req-4",
      method: "GET",
      path: "/sessions",
      headers: {},
    };
    const res = createMockRes();
    res.headersSent = true;
    const next = jest.fn();

    errorHandler(err, req, res, next);

    expect(next).toHaveBeenCalledWith(err);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});

