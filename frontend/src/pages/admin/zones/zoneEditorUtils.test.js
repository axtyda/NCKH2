import { describe, expect, it } from "vitest";
import {
  buildDeviceAssignmentUpdate,
  buildDeviceUnassignUpdate,
  getGateStatusCommand,
  getGridGateId,
  serializeLayoutForBackend,
} from "./zoneEditorUtils";

describe("zoneEditorUtils", () => {
  it("serializes arrows as directed roads and removes duplicate base roads under arrows", () => {
    const layoutData = [
      { type: "road", position: { row: 2, column: 2 }, span: { rows: 1, cols: 1 } },
      { type: "arrow", position: { row: 2, column: 2 }, span: { rows: 1, cols: 1 }, direction: "up" },
      { type: "entry", position: { row: 1, column: 1 }, span: { rows: 2, cols: 2 } },
    ];

    const serialized = serializeLayoutForBackend(layoutData, []);

    expect(serialized).toEqual([
      { row: 2, column: 2, type: "road", span: { rows: 1, cols: 1 }, direction: "up" },
      { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
    ]);
  });

  it("builds slot assignment payload with logical target and grid position", () => {
    expect(
      buildDeviceAssignmentUpdate({
        lotId: "LOT-1",
        zoneId: "ZONE-1",
        cellType: "slot",
        position: { row: 1, column: 3 },
        itemData: { slot_id: "SLOT-1" },
      })
    ).toEqual({
      grid_position: { row: 1, column: 3 },
      target: {
        kind: "slot",
        lot_id: "LOT-1",
        zone_id: "ZONE-1",
        slot_id: "SLOT-1",
      },
    });
  });

  it("builds a stable slot target id from zone and slotNumber when slot_id is missing", () => {
    expect(
      buildDeviceAssignmentUpdate({
        lotId: "LOT-1",
        zoneId: "ZONE-1",
        cellType: "slot",
        position: { row: 2, column: 5 },
        itemData: { slotNumber: "12" },
      })
    ).toEqual({
      grid_position: { row: 2, column: 5 },
      target: {
        kind: "slot",
        lot_id: "LOT-1",
        zone_id: "ZONE-1",
        slot_id: "SLOT-ZONE-1-12",
      },
    });
  });

  it("builds gate assignment payload with deterministic gate_id", () => {
    const gateId = getGridGateId("LOT-1", "ZONE-1", "entry", { row: 1, column: 1 });

    expect(
      buildDeviceAssignmentUpdate({
        lotId: "LOT-1",
        zoneId: "ZONE-1",
        cellType: "entry",
        position: { row: 1, column: 1 },
        itemData: {},
      })
    ).toEqual({
      grid_position: { row: 1, column: 1 },
      target: {
        kind: "gate",
        lot_id: "LOT-1",
        zone_id: "ZONE-1",
        gate_id: gateId,
      },
    });
  });

  it("builds unassign payload that keeps the device scoped to the zone", () => {
    expect(
      buildDeviceUnassignUpdate({
        lotId: "LOT-1",
        zoneId: "ZONE-1",
      })
    ).toEqual({
      grid_position: null,
      target: {
        kind: "zone",
        lot_id: "LOT-1",
        zone_id: "ZONE-1",
        slot_id: null,
        gate_id: null,
      },
    });
  });

  it("normalizes gate control commands from backend output", () => {
    expect(getGateStatusCommand({ latest_output: { command: "open_gate" } })).toBe("open");
    expect(getGateStatusCommand({ latest_output: { command: "close_gate" } })).toBe("close");
    expect(getGateStatusCommand({ latest_output: { command: "open" } })).toBe("open");
  });
});
