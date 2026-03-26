import { beforeEach, describe, expect, it, vi } from "vitest";
import { authorizedAdminFetch } from "../adminAuthService";
import { listGuestCards } from "./cardService";
import { getAllDevices, pairDevice } from "./deviceService";
import { getAllLots, updateLot } from "./lotService";
import { getAllMemberships } from "./membershipService";
import { getAllSessions, unifiedEntry, updateSession } from "./sessionService";
import { getAllSystemLogs } from "./systemLogService";
import { grantMembership, listUsers } from "./userService";
import { getZones, updateSlot } from "./zoneService";

vi.mock("../adminAuthService", () => ({
  authorizedAdminFetch: vi.fn(),
}));

describe("protected admin API services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authorizedAdminFetch).mockResolvedValue({ success: true });
  });

  it("routes lot requests through authorizedAdminFetch", async () => {
    await getAllLots({ page: 2, limit: 50, status: "active" });
    await updateLot("LOT-01", { lotName: "Lot A" });

    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(1, "/api/lots?page=2&limit=50&status=active", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(2, "/api/lots/LOT-01", {
      method: "PUT",
      body: JSON.stringify({ lotName: "Lot A" }),
    });
  });

  it("routes zone requests through authorizedAdminFetch", async () => {
    await getZones("LOT 01");
    await updateSlot("LOT 01", "ZONE/A", "SLOT-1", { status: "available" });

    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(1, "/api/lots/LOT%2001/zones", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(
      2,
      "/api/lots/LOT%2001/zones/ZONE%2FA/slots/SLOT-1",
      {
        method: "PATCH",
        body: JSON.stringify({ status: "available" }),
      }
    );
  });

  it("routes device requests through authorizedAdminFetch", async () => {
    await getAllDevices({ limit: 100, kind: "sensor", lot_id: "LOT-01", zone_id: "ZONE-1" });
    await pairDevice("DEV/01", { kind: "zone", lot_id: "LOT-01", zone_id: "ZONE-1" });

    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(
      1,
      "/api/devices?limit=100&kind=sensor&lot_id=LOT-01&zone_id=ZONE-1",
      {
        method: "GET",
      }
    );
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(2, "/api/devices/DEV%2F01/pair", {
      method: "POST",
      body: JSON.stringify({ kind: "zone", lot_id: "LOT-01", zone_id: "ZONE-1" }),
    });
  });

  it("routes membership, user, system log, and card requests through authorizedAdminFetch", async () => {
    await getAllMemberships();
    await listUsers();
    await grantMembership("USR-01", { plan: "monthly" });
    await getAllSystemLogs({ page: 3, limit: 20 });
    await listGuestCards();

    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(1, "/api/memberships", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(2, "/users", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(3, "/users/USR-01/grant-membership", {
      method: "POST",
      body: JSON.stringify({ plan: "monthly" }),
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(4, "/SystemLog/getAllSystemLog?page=3&limit=20", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(5, "/api/cards/guest", {
      method: "GET",
    });
  });

  it("routes session requests through authorizedAdminFetch", async () => {
    await getAllSessions({ status: "ongoing", lot_id: "LOT-01", page: 2 });
    await unifiedEntry({ rfid: "RFID-01" });
    await updateSession("SES-01", { billing_start_override: "2026-03-26T10:00:00.000Z" });

    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(1, "/api/sessions?status=ongoing&lot_id=LOT-01&page=2", {
      method: "GET",
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(2, "/api/sessions/entry", {
      method: "POST",
      body: JSON.stringify({ rfid: "RFID-01" }),
    });
    expect(authorizedAdminFetch).toHaveBeenNthCalledWith(3, "/api/sessions/SES-01", {
      method: "PUT",
      body: JSON.stringify({ billing_start_override: "2026-03-26T10:00:00.000Z" }),
    });
  });
});
