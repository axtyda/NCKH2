/**
 * Unit tests for DeviceTelemetry sampling in mqttService.
 * Within the sample interval, only the first status message per device creates a DeviceTelemetry;
 * Device (last_seen_at) is updated on every message.
 */
const Device = require("../models/Device");
const DeviceTelemetry = require("../models/DeviceTelemetry");

jest.mock("../models/Device", () => ({ findOneAndUpdate: jest.fn() }));
jest.mock("../models/DeviceTelemetry", () => {
  const MockTelemetry = jest.fn(function (doc) {
    this.save = jest.fn().mockResolvedValue(undefined);
    return this;
  });
  return MockTelemetry;
});

const mqttService = require("../services/mqttService");

beforeEach(() => {
  jest.clearAllMocks();
  mqttService.clearTelemetrySamplingState();
  Device.findOneAndUpdate.mockResolvedValue({});
});

describe("DeviceTelemetry sampling", () => {
  test("first status message with metrics creates DeviceTelemetry", async () => {
    await mqttService.handleMessage("parking/devices/D1/status", {
      metrics: { temp: 25, uptime: 100 },
    });

    expect(Device.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(DeviceTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        device_id: "D1",
        metrics: { temp: 25, uptime: 100 },
      })
    );
    expect(DeviceTelemetry.mock.results[0].value.save).toHaveBeenCalled();
  });

  test("two status messages within interval: only one DeviceTelemetry, Device updated twice", async () => {
    await mqttService.handleMessage("parking/devices/D2/status", {
      metrics: { temp: 20 },
    });
    await mqttService.handleMessage("parking/devices/D2/status", {
      metrics: { temp: 21 },
    });

    expect(Device.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(DeviceTelemetry).toHaveBeenCalledTimes(1);
    expect(DeviceTelemetry.mock.results[0].value.save).toHaveBeenCalledTimes(1);
  });

  test("status without metrics: Device updated, no DeviceTelemetry", async () => {
    await mqttService.handleMessage("parking/devices/D3/status", { heartbeat: true });

    expect(Device.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(DeviceTelemetry).not.toHaveBeenCalled();
  });

  test("after clearTelemetrySamplingState, next message for same device creates DeviceTelemetry again", async () => {
    await mqttService.handleMessage("parking/devices/D4/status", { metrics: { v: 1 } });
    expect(DeviceTelemetry).toHaveBeenCalledTimes(1);

    mqttService.clearTelemetrySamplingState();
    await mqttService.handleMessage("parking/devices/D4/status", { metrics: { v: 2 } });

    expect(DeviceTelemetry).toHaveBeenCalledTimes(2);
    expect(DeviceTelemetry.mock.results[1].value.save).toHaveBeenCalled();
  });
});
