import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/api/lotService", () => ({
  getAllLots: vi.fn(),
}));

vi.mock("../../../services/api/zoneService", () => ({
  getZones: vi.fn(),
  createZone: vi.fn(),
  deleteZone: vi.fn(),
}));

vi.mock("./ZoneListSidebar", () => ({
  default: function MockZoneListSidebar(props) {
    return (
      <div>
        <div data-testid="selected-zone-id">{props.selectedZoneId || ""}</div>
        <button type="button" onClick={props.onCreateClick}>
          open-create
        </button>
        {props.zones.map((zone) => {
          const zoneId = zone.zone_id || zone.zoneID;
          return (
            <button key={zoneId} type="button" onClick={() => props.onSelectZone(zone)}>
              {`select-${zoneId}`}
            </button>
          );
        })}
      </div>
    );
  },
}));

vi.mock("./ZoneEditorPanel", () => ({
  default: function MockZoneEditorPanel(props) {
    return (
      <div>
        <div data-testid="editor-zone-id">{props.zone?.zone_id || props.zone?.zoneID || ""}</div>
        <button type="button" onClick={() => props.onUpdateEnd(props.zone?.zone_id || props.zone?.zoneID || "")}>
          refresh-zone
        </button>
      </div>
    );
  },
}));

vi.mock("./CreateZoneDialog", () => ({
  default: function MockCreateZoneDialog(props) {
    if (!props.open) return null;
    return (
      <button
        type="button"
        onClick={() =>
          props.onSubmit({
            zoneName: "New Zone",
            floor: 1,
            totalSpace: 0,
            mapLayout: {
              row: 10,
              column: 20,
              layoutData: [],
              slots: [],
            },
          })
        }
      >
        submit-create
      </button>
    );
  },
}));

import ZoneManagementPage from "./ZoneManagementPage";
import { getAllLots } from "../../../services/api/lotService";
import { createZone, getZones } from "../../../services/api/zoneService";

describe("ZoneManagementPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAllLots.mockResolvedValue({
      data: [{ lot_id: "LOT-1", lotName: "Lot 1" }],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("keeps the selected zone after an editor refresh", async () => {
    getZones
      .mockResolvedValueOnce({
        data: [{ zone_id: "ZONE-1", zoneName: "Zone A", totalSpace: 10 }],
      })
      .mockResolvedValueOnce({
        data: [{ zone_id: "ZONE-1", zoneName: "Zone A Updated", totalSpace: 10 }],
      });

    render(<ZoneManagementPage />);

    await waitFor(() => expect(getZones).toHaveBeenCalledWith("LOT-1"));

    fireEvent.click(await screen.findByRole("button", { name: "select-ZONE-1" }));
    expect(screen.getByTestId("editor-zone-id")).toHaveTextContent("ZONE-1");

    fireEvent.click(screen.getByRole("button", { name: "refresh-zone" }));

    await waitFor(() => expect(getZones).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("selected-zone-id")).toHaveTextContent("ZONE-1"));
    expect(screen.getByTestId("editor-zone-id")).toHaveTextContent("ZONE-1");
  });

  it("reselects the zone returned by create after the list refreshes", async () => {
    getZones
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({
        data: [{ zone_id: "ZONE-NEW", zoneName: "New Zone", totalSpace: 0 }],
      });
    createZone.mockResolvedValue({
      data: { zone_id: "ZONE-NEW", zoneName: "New Zone", totalSpace: 0 },
    });

    render(<ZoneManagementPage />);

    await waitFor(() => expect(getZones).toHaveBeenCalledWith("LOT-1"));

    fireEvent.click(screen.getByRole("button", { name: "open-create" }));
    fireEvent.click(await screen.findByRole("button", { name: "submit-create" }));

    await waitFor(() =>
      expect(createZone).toHaveBeenCalledWith(
        "LOT-1",
        expect.objectContaining({ zoneName: "New Zone" })
      )
    );
    await waitFor(() => expect(getZones).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("selected-zone-id")).toHaveTextContent("ZONE-NEW"));
    expect(screen.getByTestId("editor-zone-id")).toHaveTextContent("ZONE-NEW");
  });
});
