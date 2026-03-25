import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/api/zoneService", () => ({
  updateZone: vi.fn().mockResolvedValue({}),
  updateZoneLayout: vi.fn().mockResolvedValue({}),
  updateSlot: vi.fn().mockResolvedValue({}),
}));

vi.mock("../../../services/api/deviceService", () => ({
  getAllDevices: vi.fn().mockResolvedValue({ data: [] }),
  updateDevice: vi.fn().mockResolvedValue({}),
}));

vi.mock("../../../hooks/useDeviceStatus", () => ({
  default: () => ({
    isDeviceOnline: () => false,
  }),
}));

vi.mock("./EditorToolbar", () => ({
  default: function MockEditorToolbar() {
    return <div>Mock Toolbar</div>;
  },
}));

vi.mock("./LayoutGrid", () => ({
  default: function MockLayoutGrid(props) {
    return (
      <div>
        <div data-testid="device-ids">{props.devices.map((device) => device.device_id).join(",")}</div>
        <div data-testid="unsaved-slot-toggle-enabled">
          {String(props.canToggleSlotOccupancy?.({ slotNumber: "LOCAL-ONLY", isOccupied: false }))}
        </div>
        <div data-testid="unsaved-slot-assign-enabled">
          {String(props.canAssignDevice?.("slot", { slotNumber: "LOCAL-ONLY", isOccupied: false }))}
        </div>
        <button
          type="button"
          onClick={() =>
            props.onDeviceAssign(
              "slot",
              "DEV-1",
              { row: 1, column: 3 },
              { slot_id: "SLOT-1", slotNumber: "1" }
            )
          }
        >
          assign-slot-device
        </button>
        <button
          type="button"
          onClick={() =>
            props.onToggleSlotOccupancy({
              slot_id: "SLOT-1",
              slotNumber: "1",
              isOccupied: false,
            })
          }
        >
          toggle-slot-occupancy
        </button>
        <button
          type="button"
          onClick={() =>
            props.onToggleSlotOccupancy({
              slotNumber: "LOCAL-ONLY",
              isOccupied: false,
            })
          }
        >
          toggle-unsaved-slot-occupancy
        </button>
        <button
          type="button"
          onClick={() =>
            props.onDeviceAssign(
              "slot",
              "DEV-LOCAL",
              { row: 2, column: 5 },
              { slotNumber: "LOCAL-ONLY" }
            )
          }
        >
          assign-unsaved-slot-device
        </button>
      </div>
    );
  },
}));

import ZoneEditorPanel from "./ZoneEditorPanel";
import { updateSlot } from "../../../services/api/zoneService";
import { getAllDevices, updateDevice } from "../../../services/api/deviceService";

describe("ZoneEditorPanel", () => {
  const baseZone = {
    zone_id: "ZONE-1",
    zoneName: "Zone A",
    totalSpace: 10,
    mapLayout: {
      row: 6,
      column: 8,
      layoutData: [],
      slots: [
        {
          slot_id: "SLOT-1",
          slotNumber: "1",
          isOccupied: false,
          status: "available",
          position: { row: 1, column: 3 },
          span: { rows: 1, cols: 2 },
        },
      ],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getAllDevices.mockResolvedValue({ data: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it("assigns a device with a logical slot target and grid position", async () => {
    render(<ZoneEditorPanel lotId="LOT-1" zone={baseZone} onUpdateEnd={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "assign-slot-device" }));

    await waitFor(() =>
      expect(updateDevice).toHaveBeenCalledWith("DEV-1", {
        grid_position: { row: 1, column: 3 },
        target: {
          kind: "slot",
          lot_id: "LOT-1",
          zone_id: "ZONE-1",
          slot_id: "SLOT-1",
        },
      })
    );
  });

  it("shows lot-scoped devices alongside current-zone devices", async () => {
    getAllDevices.mockResolvedValueOnce({
      data: [
        { device_id: "DEV-LOT", target: { kind: "lot", lot_id: "LOT-1" } },
        { device_id: "DEV-ZONE", target: { kind: "zone", lot_id: "LOT-1", zone_id: "ZONE-1" } },
        { device_id: "DEV-OTHER-ZONE", target: { kind: "zone", lot_id: "LOT-1", zone_id: "ZONE-9" } },
        { device_id: "DEV-OTHER-LOT", target: { kind: "lot", lot_id: "LOT-9" } },
      ],
    });

    render(<ZoneEditorPanel lotId="LOT-1" zone={baseZone} onUpdateEnd={vi.fn()} />);

    await waitFor(() =>
      expect(getAllDevices).toHaveBeenCalledWith({ lot_id: "LOT-1", limit: 100 })
    );

    await waitFor(() =>
      expect(screen.getByTestId("device-ids").textContent).toBe("DEV-LOT,DEV-ZONE")
    );
  });

  it("updates occupancy through the slot API instead of waiting for layout save", async () => {
    render(<ZoneEditorPanel lotId="LOT-1" zone={baseZone} onUpdateEnd={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "toggle-slot-occupancy" }));

    await waitFor(() =>
      expect(updateSlot).toHaveBeenCalledWith("LOT-1", "ZONE-1", "SLOT-1", {
        isOccupied: true,
        status: "unavailable",
      })
    );
  });

  it("blocks occupancy updates for slots that have not been saved yet", async () => {
    render(<ZoneEditorPanel lotId="LOT-1" zone={baseZone} onUpdateEnd={vi.fn()} />);

    expect(screen.getByTestId("unsaved-slot-toggle-enabled")).toHaveTextContent("false");

    fireEvent.click(screen.getByRole("button", { name: "toggle-unsaved-slot-occupancy" }));

    await waitFor(() =>
      expect(screen.getByText("Vui long luu bo cuc truoc khi cap nhat trang thai o do")).toBeInTheDocument()
    );
    expect(updateSlot).not.toHaveBeenCalled();
  });

  it("blocks device assignment for slots that have not been saved yet", async () => {
    render(<ZoneEditorPanel lotId="LOT-1" zone={baseZone} onUpdateEnd={vi.fn()} />);

    expect(screen.getByTestId("unsaved-slot-assign-enabled")).toHaveTextContent("false");

    fireEvent.click(screen.getByRole("button", { name: "assign-unsaved-slot-device" }));

    await waitFor(() =>
      expect(screen.getByText("Vui long luu bo cuc truoc khi gan thiet bi")).toBeInTheDocument()
    );
    expect(updateDevice).not.toHaveBeenCalled();
  });
});
