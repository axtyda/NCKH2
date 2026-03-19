import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/adminAuthService", () => ({
  clearAdminSession: vi.fn(),
  getAdminAccessToken: vi.fn(),
  getCurrentUserRole: vi.fn(),
  loginAdmin: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));

vi.mock("./pages/SettingsPage", () => ({
  default: function MockSettingsPage() {
    return <div>Mock Settings Page</div>;
  },
}));

import App from "./App";
import {
  getAdminAccessToken,
  getCurrentUserRole,
} from "./services/adminAuthService";

describe("App admin route guard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows admin login when no admin session exists", async () => {
    vi.mocked(getAdminAccessToken).mockReturnValue("");
    vi.mocked(getCurrentUserRole).mockReturnValue(null);

    render(<App />);

    expect(await screen.findByText("Admin sign in")).toBeInTheDocument();
  });

  it("redirects authenticated admin to settings route", async () => {
    vi.mocked(getAdminAccessToken).mockReturnValue("token-1");
    vi.mocked(getCurrentUserRole).mockReturnValue("admin");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Mock Settings Page")).toBeInTheDocument();
    });
  });
});
