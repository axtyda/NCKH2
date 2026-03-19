import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminLoginPage from "./AdminLoginPage";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});

describe("AdminLoginPage", () => {
  it("shows validation error when fields are missing", async () => {
    const onLogin = vi.fn();
    render(<AdminLoginPage onLogin={onLogin} loading={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText(/Please enter your username\/email and password/i)).toBeInTheDocument();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it("sends email payload when input contains @", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AdminLoginPage onLogin={onLogin} loading={false} />);

    fireEvent.change(screen.getByLabelText("Username or email"), {
      target: { value: "admin@test.local" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Passw0rd!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(onLogin).toHaveBeenCalledWith({
        email: "admin@test.local",
        password: "Passw0rd!",
      })
    );
  });

  it("sends user_name payload when input is not email", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AdminLoginPage onLogin={onLogin} loading={false} />);

    fireEvent.change(screen.getByLabelText("Username or email"), {
      target: { value: "admin" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Passw0rd!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(onLogin).toHaveBeenCalledWith({
        user_name: "admin",
        password: "Passw0rd!",
      })
    );
  });
});
