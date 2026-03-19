import { useState } from "react";
import { Button } from "../components/ui/Button";

function AdminLoginPage({ onLogin, loading }) {
  const [emailOrUserName, setEmailOrUserName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!emailOrUserName.trim() || !password) {
      setError("Please enter your username/email and password.");
      return;
    }

    const payload = emailOrUserName.includes("@")
      ? { email: emailOrUserName.trim(), password }
      : { user_name: emailOrUserName.trim(), password };

    if (import.meta.env.MODE !== "production") {
      console.debug("admin-auth.login.submit", {
        hasEmail: Boolean(payload.email),
        hasUserName: Boolean(payload.user_name),
      });
    }

    try {
      await onLogin(payload);
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-auth.login.success");
      }
    } catch (err) {
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-auth.login.failure", { message: err?.message || "Login failed" });
      }
      setError(err?.message || "Login failed");
    }
  }

  return (
    <div
      style={{
        minHeight: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--grid-sm)",
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          maxWidth: 420,
          display: "flex",
          flexDirection: "column",
          gap: "var(--grid-xs)",
          border: "1px solid var(--color-grey-300)",
          borderRadius: 12,
          padding: "var(--grid-sm)",
          background: "var(--color-grey-100)",
        }}
      >
        <h1 style={{ margin: 0, fontFamily: "var(--font-primary)" }}>Admin sign in</h1>
        <p style={{ margin: 0, color: "var(--color-grey-600)", fontFamily: "var(--font-secondary)" }}>
          Management desktop is admin-only.
        </p>

        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontFamily: "var(--font-secondary)" }}>Username or email</span>
          <input
            value={emailOrUserName}
            onChange={(e) => setEmailOrUserName(e.target.value)}
            autoComplete="username"
            style={{ padding: 10, borderRadius: 8, border: "1px solid var(--color-grey-400)" }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontFamily: "var(--font-secondary)" }}>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            style={{ padding: 10, borderRadius: 8, border: "1px solid var(--color-grey-400)" }}
          />
        </label>

        {error ? (
          <p style={{ margin: 0, color: "var(--color-error-main)", fontFamily: "var(--font-secondary)" }}>
            {error}
          </p>
        ) : null}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--grid-xs)" }}>
          <Button type="submit" color="primary" size="medium" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default AdminLoginPage;
