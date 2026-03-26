import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  authorizedAdminFetch,
  clearAdminSession,
  getAdminAccessToken,
  loginAdmin,
  refreshAdminSession,
  setUnauthorizedHandler,
} from "./adminAuthService";

function createStorageMock() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
}

describe("adminAuthService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.localStorage = createStorageMock();
    globalThis.sessionStorage = createStorageMock();
    localStorage.clear();
    sessionStorage.clear();
    clearAdminSession();
    setUnauthorizedHandler(null);
  });

  it("stores access and refresh token on successful login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: { token: "access-1", accessToken: "access-1", refreshToken: "refresh-1" },
        }),
      })
    );

    await loginAdmin({ user_name: "admin", password: "Passw0rd!" });

    expect(getAdminAccessToken()).toBe("access-1");
    expect(localStorage.getItem("adminAccessToken")).toBe("access-1");
    expect(localStorage.getItem("adminRefreshToken")).toBe("refresh-1");
    // Legacy compatibility key
    expect(localStorage.getItem("accessToken")).toBe("access-1");
    expect(localStorage.getItem("authToken")).toBe("access-1");
    expect(localStorage.getItem("token")).toBe("access-1");
  });

  it("retries authorized fetch once after successful refresh", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        // login
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            data: { token: "expired-access", accessToken: "expired-access", refreshToken: "r1" },
          }),
        })
        // first protected call -> 401
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ success: false, message: "Token expired" }),
        })
        // refresh
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            data: { token: "new-access", accessToken: "new-access", refreshToken: "r2" },
          }),
        })
        // retry protected call
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, data: { theme: "dark" } }),
        })
    );

    await loginAdmin({ user_name: "admin", password: "Passw0rd!" });
    const result = await authorizedAdminFetch("/api/settings/me", { method: "GET" });

    expect(result.success).toBe(true);
    expect(localStorage.getItem("adminAccessToken")).toBe("new-access");
    expect(localStorage.getItem("adminRefreshToken")).toBe("r2");
    expect(vi.mocked(fetch).mock.calls[1][1].headers.Authorization).toBe("Bearer expired-access");
    expect(vi.mocked(fetch).mock.calls[3][1].headers.Authorization).toBe("Bearer new-access");
  });

  it("clears session and calls unauthorized handler when refresh fails", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    vi.stubGlobal(
      "fetch",
      vi.fn()
        // login
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            data: { token: "expired-access", accessToken: "expired-access", refreshToken: "r1" },
          }),
        })
        // first protected call -> 401
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ success: false, message: "Token expired" }),
        })
        // refresh -> fail
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ success: false, message: "Refresh token expired" }),
        })
    );

    await loginAdmin({ user_name: "admin", password: "Passw0rd!" });

    await expect(authorizedAdminFetch("/api/settings/me", { method: "GET" })).rejects.toThrow();
    expect(localStorage.getItem("adminAccessToken")).toBeNull();
    expect(localStorage.getItem("adminRefreshToken")).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("supports legacy access token fallback", async () => {
    localStorage.setItem("accessToken", "legacy-access");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { ok: true } }),
      })
    );

    const body = await authorizedAdminFetch("/api/settings/me", { method: "GET" });

    expect(body.success).toBe(true);
    const [, options] = vi.mocked(fetch).mock.calls[0];
    expect(options.headers.Authorization).toBe("Bearer legacy-access");
  });
});
