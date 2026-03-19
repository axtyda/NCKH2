import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import SettingsPage from "./SettingsPage";
import { clearAdminSession } from "../services/adminAuthService";

function makeJwt(role = "user") {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ sub: "UID123", role }));
  return `${header}.${payload}.sig`;
}

describe("SettingsPage", () => {
  function createStorageMock() {
    const store = new Map();
    return {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.localStorage = createStorageMock();
    globalThis.sessionStorage = createStorageMock();
    localStorage.clear();
    sessionStorage.clear();
    clearAdminSession();
  });

  it("loads and saves personal theme settings", async () => {
    localStorage.setItem("accessToken", makeJwt("user"));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { theme: "dark" } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { theme: "light" } }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsPage />);

    await waitFor(() => expect(screen.getByLabelText("Theme").value).toBe("dark"));
    fireEvent.change(screen.getByLabelText("Theme"), { target: { value: "light" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.getByText("Personal settings saved.")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/settings/me"),
      expect.objectContaining({ method: "PUT" })
    );
  });

  it("shows admin runtime config section for admin role", async () => {
    localStorage.setItem("accessToken", makeJwt("admin"));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { theme: "system" } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          rate_per_hour: 10000,
          max_membership_covered_hours: 0,
          bill_prefer_fixed_when_both: true,
          anpr_confidence_threshold: 0.8,
          session_completion_mode: "operator",
          pagination_max_limit: 100,
          session_stuck_threshold_hours: 24,
          gate_open_duration_ms: 5000,
          membership_payment_method: "qr",
          effects: { rate_per_hour: "immediate" },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsPage />);

    await waitFor(() => expect(screen.getByText("System Runtime Config (Admin)")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/config"),
      expect.objectContaining({ method: "GET" })
    );
  });
});

