import { useEffect, useMemo, useState } from "react";
import { Button } from "../components/ui/Button";
import {
  coerceRuntimeInput,
  getCurrentUserRole,
  getMySettings,
  getRuntimeConfig,
  patchRuntimeConfig,
  RUNTIME_FIELD_META,
  RUNTIME_KEYS,
  updateMySettings,
} from "../services/settingsService";

const THEME_OPTIONS = ["light", "dark", "system"];
const SENSITIVE_MASK = "••••";
const PAGE_MAX_WIDTH = 1600;
const CARD_RADIUS = 4;
const CARD_STYLE = {
  border: "1px solid var(--color-grey-300)",
  borderRadius: `${CARD_RADIUS}px`,
  padding: "var(--grid-sm)",
  background: "var(--color-grey-100)",
  boxShadow: "0 12px 24px rgba(0, 0, 0, 0.06)",
};
const SUBCARD_STYLE = {
  border: "1px solid var(--color-grey-300)",
  borderRadius: 4,
  padding: "var(--grid-sm)",
  background: "var(--color-grey-100)",
  boxShadow: "none",
};
const CONTROL_BLOCK_STYLE = {
  border: "1px solid var(--color-grey-300)",
  borderRadius: 4,
  padding: "var(--grid-xs)",
  background: "var(--color-grey-200)",
};

function SettingsPage() {
  const [personalTheme, setPersonalTheme] = useState("system");
  const [initialPersonalTheme, setInitialPersonalTheme] = useState("system");
  const [runtimeConfig, setRuntimeConfig] = useState({});
  const [initialRuntimeConfig, setInitialRuntimeConfig] = useState({});
  const [effectiveRuntimeConfig, setEffectiveRuntimeConfig] = useState({});
  const [envRuntimeConfig, setEnvRuntimeConfig] = useState({});
  const [runtimeMode, setRuntimeMode] = useState("env"); // "env" | "effective"
  const [effects, setEffects] = useState({});
  const [loading, setLoading] = useState(true);
  const [personalMessage, setPersonalMessage] = useState("");
  const [runtimeMessage, setRuntimeMessage] = useState("");
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingRuntime, setSavingRuntime] = useState(false);
  const [sensitiveRevealMode, setSensitiveRevealMode] = useState(false);
  const [sensitiveEditingEnabled, setSensitiveEditingEnabled] = useState(false);
  const [sensitiveConfirm, setSensitiveConfirm] = useState("");
  const [sensitiveAdminPassword, setSensitiveAdminPassword] = useState("");
  const [revealingSensitive, setRevealingSensitive] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    // Default to "System (Admin)" when admin, so runtime appears immediately on this screen.
    return getCurrentUserRole() === "admin" ? "runtime" : "personal";
  });
  const [activeFieldKey, setActiveFieldKey] = useState(null);

  const role = useMemo(() => getCurrentUserRole(), []);
  const isAdmin = role === "admin";
  const personalDirty = personalTheme !== initialPersonalTheme;
  const runtimeDirty = JSON.stringify(runtimeConfig) !== JSON.stringify(initialRuntimeConfig);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-settings.load.start", { isAdmin });
      }
      setLoading(true);
      setPersonalMessage("");
      setRuntimeMessage("");
      try {
        const personal = await getMySettings();
        if (!mounted) return;
        const theme = personal?.theme || "system";
        setPersonalTheme(theme);
        setInitialPersonalTheme(theme);

        if (isAdmin) {
          const runtime = await getRuntimeConfig();
          if (!mounted) return;
          // Sensitive keys come back masked (e.g. "••••").
          // Keep the masked value for display; we prevent updates unless sensitive editing is explicitly enabled.
          setEffectiveRuntimeConfig(runtime.editable || {});
          setEnvRuntimeConfig(runtime.envEditable || runtime.editable || {});

          // Default: show .env-derived defaults first, while still allowing switching back.
          setRuntimeMode("env");
          setRuntimeConfig(runtime.envEditable || runtime.editable || {});
          setInitialRuntimeConfig(runtime.envEditable || runtime.editable || {});
          setEffects(runtime.effects || {});

          // If admin had sensitive editing enabled (e.g. hot reload), reset it.
          setSensitiveRevealMode(false);
          setSensitiveEditingEnabled(false);
          setSensitiveConfirm("");
        }
        if (import.meta.env.MODE !== "production") {
          console.debug("admin-settings.load.success", { isAdmin });
        }
      } catch (err) {
        if (!mounted) return;
        setPersonalMessage(err.message || "Failed to load settings");
        if (import.meta.env.MODE !== "production") {
          console.debug("admin-settings.load.failure", { message: err?.message || "Failed to load settings" });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  async function handleSavePersonal() {
    if (import.meta.env.MODE !== "production") {
      console.debug("admin-settings.personal.save.start");
    }
    setSavingPersonal(true);
    setPersonalMessage("");
    try {
      const saved = await updateMySettings({ theme: personalTheme });
      setPersonalTheme(saved.theme || "system");
      setInitialPersonalTheme(saved.theme || "system");
      setPersonalMessage("Personal settings saved.");
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-settings.personal.save.success");
      }
    } catch (err) {
      setPersonalMessage(err.message || "Failed to save personal settings");
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-settings.personal.save.failure", { message: err?.message || "Failed to save personal settings" });
      }
    } finally {
      setSavingPersonal(false);
    }
  }

  async function handleSaveRuntime() {
    if (import.meta.env.MODE !== "production") {
      console.debug("admin-settings.runtime.save.start");
    }
    setSavingRuntime(true);
    setRuntimeMessage("");
    try {
      const payload = {};
      for (const key of RUNTIME_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(runtimeConfig, key)) continue;

        // Safety: never patch sensitive keys unless explicitly enabled AND user provided a new non-empty value.
        if (RUNTIME_FIELD_META[key]?.sensitive) {
          if (!sensitiveEditingEnabled) continue;
          if (!runtimeConfig[key] || runtimeConfig[key] === SENSITIVE_MASK) continue;
        }

        if (runtimeConfig[key] !== initialRuntimeConfig[key]) {
          payload[key] = coerceRuntimeInput(key, runtimeConfig[key]);
        }
      }

      if (Object.keys(payload).length === 0) {
        setRuntimeMessage("No system config changes to save.");
        return;
      }

      const currentMode = runtimeMode;
      const result = await patchRuntimeConfig(payload);

      // Refresh both "effective runtime" and ".env preview" so the form stays consistent.
      const refreshed = await getRuntimeConfig({
        revealSensitive: sensitiveEditingEnabled && Boolean(sensitiveAdminPassword),
        adminPassword: sensitiveAdminPassword,
      });
      setEffectiveRuntimeConfig(refreshed.editable || {});
      setEnvRuntimeConfig(refreshed.envEditable || refreshed.editable || {});
      setEffects(refreshed.effects || {});

      const nextConfig = currentMode === "env" ? refreshed.envEditable || refreshed.editable || {} : refreshed.editable || {};
      setRuntimeConfig(nextConfig);
      setInitialRuntimeConfig(nextConfig);

      // Keep sensitive UX safe after saving: disable editing and clear any masked placeholders.
      setSensitiveRevealMode(false);
      setSensitiveEditingEnabled(false);
      setSensitiveConfirm("");

      if (result.requires_auth_reconfirm?.length) {
        setRuntimeMessage(`Saved. Auth re-confirm required for: ${result.requires_auth_reconfirm.join(", ")}`);
      } else if (result.requires_restart?.length) {
        setRuntimeMessage(`Saved. Restart required for: ${result.requires_restart.join(", ")}`);
      } else {
        setRuntimeMessage("System config saved.");
      }
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-settings.runtime.save.success");
      }
    } catch (err) {
      setRuntimeMessage(err.message || "Failed to save runtime config");
      if (import.meta.env.MODE !== "production") {
        console.debug("admin-settings.runtime.save.failure", { message: err?.message || "Failed to save runtime config" });
      }
    } finally {
      setSavingRuntime(false);
    }
  }

  function updateRuntimeField(key, value) {
    setRuntimeConfig((prev) => ({ ...prev, [key]: value }));
  }

  function renderEffectHint(effect) {
    if (!effect) return null;
    if (effect === "immediate") return <small style={{ color: "var(--color-grey-500)" }}>(immediate)</small>;
    if (effect === "restart_required") return <small style={{ color: "var(--color-grey-500)" }}>(restart required)</small>;
    if (effect === "auth_reconfirm_required") {
      return <small style={{ color: "var(--color-grey-500)" }}>(restart + re-login required)</small>;
    }
    return <small style={{ color: "var(--color-grey-500)" }}>(effect: {effect})</small>;
  }

  function shouldShowEffectHint(key) {
    return activeFieldKey === key;
  }

  function renderRuntimeField(key) {
    const meta = RUNTIME_FIELD_META[key];
    const value = runtimeConfig[key];
    const effect = effects[key];
    if (!meta) return null;
    const isSensitive = Boolean(meta.sensitive);
    const editingEnabled = !isSensitive || sensitiveEditingEnabled;

    // Safety UX: when editing is not enabled, show a stable masked value.
    if (isSensitive && !editingEnabled) {
      return (
        <label
          key={key}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
          <input
            aria-label={meta.label}
            type="text"
            value={SENSITIVE_MASK}
            disabled
            style={{
              padding: 10,
              borderRadius: 4,
              border: "1px solid var(--color-grey-400)",
              background: "var(--color-white)",
              color: "var(--color-grey-900)",
            }}
          />
          {shouldShowEffectHint(key) ? renderEffectHint(effect) : null}
          <small style={{ color: "var(--color-grey-500)" }}>Stored in config store; GET value may be masked.</small>
        </label>
      );
    }

    if (meta.type === "boolean") {
      return (
        <label
          key={key}
          style={{ display: "flex", gap: 10, alignItems: "center", fontFamily: "var(--font-secondary)" }}
        >
          <input
            type="checkbox"
            checked={Boolean(value)}
            onFocus={() => setActiveFieldKey(key)}
            onBlur={() => setActiveFieldKey((cur) => (cur === key ? null : cur))}
            onChange={(e) => updateRuntimeField(key, e.target.checked)}
          />
          <span>{meta.label}</span>
          {shouldShowEffectHint(key) ? renderEffectHint(effect) : null}
        </label>
      );
    }

    if (meta.type === "select") {
      return (
        <label
          key={key}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
          <select
            aria-label={meta.label}
            value={String(value ?? "")}
            onChange={(e) => updateRuntimeField(key, e.target.value)}
            disabled={!editingEnabled}
            onFocus={() => setActiveFieldKey(key)}
            onBlur={() => setActiveFieldKey((cur) => (cur === key ? null : cur))}
            style={{
              padding: 10,
              borderRadius: 4,
              border: "1px solid var(--color-grey-400)",
              background: "var(--color-white)",
              color: "var(--color-grey-900)",
            }}
          >
            {meta.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          {shouldShowEffectHint(key) ? renderEffectHint(effect) : null}
        </label>
      );
    }

    // Once the admin passes the reveal flow, show the real characters instead of password bullets.
    const inputType = meta.type === "password" ? (editingEnabled ? "text" : "password") : "text";
    const inputMode = meta.type === "number" ? "numeric" : undefined;

    if (meta.type === "number") {
      return (
        <label
          key={key}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
          <input
            aria-label={meta.label}
            type="number"
            inputMode={inputMode}
            value={String(value ?? "")}
            onChange={(e) => updateRuntimeField(key, e.target.value)}
            disabled={!editingEnabled}
            onFocus={() => setActiveFieldKey(key)}
            onBlur={() => setActiveFieldKey((cur) => (cur === key ? null : cur))}
            style={{
              padding: 10,
              borderRadius: 4,
              border: "1px solid var(--color-grey-400)",
              background: "var(--color-white)",
              color: "var(--color-grey-900)",
            }}
          />
          {shouldShowEffectHint(key) ? renderEffectHint(effect) : null}
        </label>
      );
    }

    return (
      <label
        key={key}
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
        <input
          aria-label={meta.label}
          type={inputType}
          value={String(value ?? "")}
          onChange={(e) => updateRuntimeField(key, e.target.value)}
          disabled={!editingEnabled}
          onFocus={() => setActiveFieldKey(key)}
          onBlur={() => setActiveFieldKey((cur) => (cur === key ? null : cur))}
          style={{
            padding: 10,
            borderRadius: 4,
            border: "1px solid var(--color-grey-400)",
            background: "var(--color-white)",
            color: "var(--color-grey-900)",
          }}
        />
        {shouldShowEffectHint(key) ? renderEffectHint(effect) : null}
        {meta.sensitive ? (
          <small style={{ color: "var(--color-grey-500)" }}>
            Stored in config store; GET value may be masked.
          </small>
        ) : null}
      </label>
    );
  }

  function hideSensitiveEditing() {
    setSensitiveRevealMode(false);
    setSensitiveEditingEnabled(false);
    setSensitiveConfirm("");
    setSensitiveAdminPassword("");
    const maskSensitiveObj = (obj) => {
      const out = { ...obj };
      for (const key of RUNTIME_KEYS) {
        if (RUNTIME_FIELD_META[key]?.sensitive && Object.prototype.hasOwnProperty.call(out, key)) out[key] = SENSITIVE_MASK;
      }
      return out;
    };
    const maskedEffective = maskSensitiveObj(effectiveRuntimeConfig);
    const maskedEnv = maskSensitiveObj(envRuntimeConfig);
    const nextConfig = runtimeMode === "env" ? maskedEnv : maskedEffective;
    setEffectiveRuntimeConfig(maskedEffective);
    setEnvRuntimeConfig(maskedEnv);
    setRuntimeConfig(nextConfig);
    setInitialRuntimeConfig(nextConfig);
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--grid-sm)",
        minHeight: "100%",
        padding: "var(--grid-sm)",
        maxWidth: `${PAGE_MAX_WIDTH}px`,
        margin: "0 auto",
        background: "var(--color-grey-100)",
        color: "var(--color-grey-900)",
        borderRadius: 0,
        boxShadow: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--grid-sm)", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontFamily: "var(--font-primary)", margin: 0, fontSize: 22 }}>Settings</h1>
          <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-500)", margin: "var(--grid-xs) 0 0 0", fontSize: 13 }}>
            Manage personal theme preference and runtime system configuration.
          </p>
        </div>
        {isAdmin && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
            <div style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-700)", fontSize: 12 }}>Admin runtime controls</div>
            <div style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)", fontSize: 12 }}>
              Sensitive keys require explicit reveal & confirmation
            </div>
          </div>
        )}
      </div>

      {loading && <p style={{ fontFamily: "var(--font-secondary)", margin: 0 }}>Loading settings...</p>}

      {isAdmin ? (
        <div
          role="tablist"
          aria-label="Settings tabs"
          style={{
            display: "flex",
            gap: "var(--grid-xs)",
            borderBottom: "1px solid var(--color-grey-300)",
            paddingBottom: 0,
            marginTop: "var(--grid-sm)",
            flexWrap: "wrap",
            background: "transparent",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "personal"}
            onClick={() => setActiveTab("personal")}
            style={{
              appearance: "none",
              border: "none",
              borderBottom: activeTab === "personal" ? "3px solid var(--color-grey-900)" : "3px solid transparent",
              background: "transparent",
              borderRadius: 0,
              padding: "10px 18px 12px 18px",
              color: "var(--color-grey-900)",
              cursor: "pointer",
              fontFamily: "var(--font-secondary)",
              fontSize: 14,
              lineHeight: 1,
            }}
          >
            Personal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "runtime"}
            onClick={() => setActiveTab("runtime")}
            style={{
              appearance: "none",
              border: "none",
              borderBottom: activeTab === "runtime" ? "3px solid var(--color-grey-900)" : "3px solid transparent",
              background: "transparent",
              borderRadius: 0,
              padding: "10px 18px 12px 18px",
              color: "var(--color-grey-900)",
              cursor: "pointer",
              fontFamily: "var(--font-secondary)",
              fontSize: 14,
              lineHeight: 1,
            }}
          >
            System (Admin)
          </button>
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--grid-sm)" }}>
        {activeTab === "personal" && (
          <section style={CARD_STYLE}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--grid-xs)", flexWrap: "wrap" }}>
              <h2 style={{ fontFamily: "var(--font-primary)", margin: 0 }}>Personal Config</h2>
              {personalDirty ? (
                <small style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)" }}>Unsaved changes</small>
              ) : null}
            </div>

            <div style={{ marginTop: "var(--grid-xs)" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 280 }}>
                <span style={{ fontFamily: "var(--font-secondary)" }}>Theme</span>
                <select
                  aria-label="Theme"
                  value={personalTheme}
                  onChange={(e) => setPersonalTheme(e.target.value)}
                  style={{
                    padding: 10,
                    borderRadius: 4,
                    border: "1px solid var(--color-grey-400)",
                    background: "var(--color-white)",
                    color: "var(--color-grey-900)",
                  }}
                >
                  {THEME_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ marginTop: "var(--grid-xs)", display: "flex", gap: "var(--grid-xs)", alignItems: "center", flexWrap: "wrap" }}>
              <Button type="button" color="primary" size="medium" onClick={handleSavePersonal} disabled={savingPersonal || !personalDirty}>
                {savingPersonal ? "Saving..." : "Save changes"}
              </Button>
              {personalMessage && (
                <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)", margin: 0 }}>{personalMessage}</p>
              )}
            </div>
          </section>
        )}

        {isAdmin && activeTab === "runtime" && (
          <section style={CARD_STYLE}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--grid-xs)", flexWrap: "wrap" }}>
              <h2 style={{ fontFamily: "var(--font-primary)", margin: 0 }}>System Runtime Config (Admin)</h2>
              {runtimeDirty ? (
                <small style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)" }}>Unsaved changes</small>
              ) : null}
            </div>

            <div style={{ marginTop: "var(--grid-xs)", display: "flex", gap: "var(--grid-xs)", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <small style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)" }}>
                Showing <b>{runtimeMode === "env" ? ".env preview" : "effective runtime"}</b> values in the form.
              </small>
              {runtimeMode === "env" ? (
                <Button
                  type="button"
                  color="secondary"
                  size="medium"
                  onClick={() => {
                    setRuntimeMode("effective");
                    setRuntimeConfig(effectiveRuntimeConfig);
                    setInitialRuntimeConfig(effectiveRuntimeConfig);
                    hideSensitiveEditing();
                    setRuntimeMessage("Switched to current effective runtime values.");
                  }}
                  disabled={savingRuntime}
                >
                  Use current runtime
                </Button>
              ) : (
                <Button
                  type="button"
                  color="secondary"
                  size="medium"
                  onClick={() => {
                    setRuntimeMode("env");
                    setRuntimeConfig(envRuntimeConfig);
                    setInitialRuntimeConfig(envRuntimeConfig);
                    hideSensitiveEditing();
                    setRuntimeMessage("Loaded .env defaults into the form.");
                  }}
                  disabled={savingRuntime}
                >
                  Use .env preview
                </Button>
              )}
            </div>

            {(() => {
              const runtimeKeys = RUNTIME_KEYS.filter((k) => Object.prototype.hasOwnProperty.call(runtimeConfig, k));
              const sensitiveKeys = runtimeKeys.filter((k) => RUNTIME_FIELD_META[k]?.sensitive);
              const operationalKeys = runtimeKeys.filter(
                (k) => !RUNTIME_FIELD_META[k]?.sensitive && effects[k] === "immediate"
              );
              const restartKeys = runtimeKeys.filter(
                (k) => !RUNTIME_FIELD_META[k]?.sensitive && effects[k] !== "immediate"
              );

              return (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 18,
                  }}
                >
                  {operationalKeys.length > 0 && (
                    <div
                      style={{
                        ...SUBCARD_STYLE,
                        gridColumn: restartKeys.length > 0 ? undefined : "1 / -1",
                      }}
                    >
                      <h3 style={{ fontFamily: "var(--font-primary)", margin: 0, fontSize: 16 }}>Operational (Immediate)</h3>
                      <div
                        style={{
                          marginTop: "var(--grid-xs)",
                          display: "grid",
                          gap: 12,
                          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                        }}
                      >
                        {operationalKeys.map((key) => renderRuntimeField(key))}
                      </div>
                    </div>
                  )}

                  {restartKeys.length > 0 && (
                    <div
                      style={{
                        ...SUBCARD_STYLE,
                        gridColumn: operationalKeys.length > 0 ? undefined : "1 / -1",
                      }}
                    >
                      <h3 style={{ fontFamily: "var(--font-primary)", margin: 0, fontSize: 16 }}>
                        Restart Required (Restart / Re-login)
                      </h3>
                      <div
                        style={{
                          marginTop: "var(--grid-xs)",
                          display: "grid",
                          gap: 12,
                          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                        }}
                      >
                        {restartKeys.map((key) => renderRuntimeField(key))}
                      </div>
                    </div>
                  )}

                  {sensitiveKeys.length > 0 && (
                    <div style={{ ...SUBCARD_STYLE, gridColumn: "1 / -1" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--grid-xs)", flexWrap: "wrap" }}>
                        <h3 style={{ fontFamily: "var(--font-primary)", margin: 0, fontSize: 16 }}>Sensitive (Auth-Critical)</h3>
                        <small style={{ fontFamily: "var(--font-secondary)", color: "var(--color-warning-dark)", fontSize: 12 }}>
                          Guarded
                        </small>
                      </div>
                      <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)", margin: "var(--grid-xs) 0 0 0" }}>
                        Values may be masked in GET. To change them safely, you must explicitly enable sensitive editing.
                      </p>

                      {!sensitiveRevealMode && !sensitiveEditingEnabled && (
                        <div style={{ marginTop: "var(--grid-sm)" }}>
                          <div style={{ display: "flex", gap: "var(--grid-xs)", alignItems: "center", flexWrap: "wrap" }}>
                            <Button
                              type="button"
                              color="primary"
                              size="medium"
                              onClick={() => {
                                setSensitiveRevealMode(true);
                                setSensitiveConfirm("");
                                setSensitiveAdminPassword("");
                              }}
                            >
                              Reveal sensitive fields
                            </Button>
                            <small style={{ color: "var(--color-grey-600)" }}>(requires confirmation)</small>
                          </div>
                        </div>
                      )}

                      {sensitiveRevealMode && !sensitiveEditingEnabled && (
                        <div style={{ marginTop: "var(--grid-sm)" }}>
                          <div style={{ ...CONTROL_BLOCK_STYLE, borderColor: "var(--color-warning-dark)", background: "rgba(255, 171, 0, 0.06)" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                              <p style={{ margin: 0, fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)" }}>
                                Type <b>CONFIRM</b> to enable editing for sensitive/auth-critical keys.
                              </p>
                              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr" }}>
                                <label style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 360 }}>
                                  <span style={{ fontFamily: "var(--font-secondary)" }}>Confirmation</span>
                                  <input
                                    aria-label="Sensitive edit confirmation"
                                    type="text"
                                    value={sensitiveConfirm}
                                    onChange={(e) => setSensitiveConfirm(e.target.value)}
                                  style={{ padding: 10, borderRadius: 4, border: "1px solid var(--color-grey-400)", background: "var(--color-white)", color: "var(--color-grey-900)" }}
                                  />
                                </label>

                                <label style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 360 }}>
                                  <span style={{ fontFamily: "var(--font-secondary)" }}>Re-enter admin password</span>
                                  <input
                                    aria-label="Re-enter admin password"
                                    type="password"
                                    value={sensitiveAdminPassword}
                                    onChange={(e) => setSensitiveAdminPassword(e.target.value)}
                                    style={{ padding: 10, borderRadius: 4, border: "1px solid var(--color-grey-400)", background: "var(--color-white)", color: "var(--color-grey-900)" }}
                                  />
                                </label>
                              </div>
                              <div style={{ display: "flex", gap: "var(--grid-xs)", alignItems: "center", flexWrap: "wrap" }}>
                                <Button
                                  type="button"
                                  color="primary"
                                  size="medium"
                                  disabled={sensitiveConfirm !== "CONFIRM" || !sensitiveAdminPassword || revealingSensitive}
                                  onClick={async () => {
                                    setRevealingSensitive(true);
                                    setRuntimeMessage("");
                                    try {
                                      const refreshed = await getRuntimeConfig({
                                        revealSensitive: true,
                                        adminPassword: sensitiveAdminPassword,
                                      });

                                      setEffectiveRuntimeConfig(refreshed.editable || {});
                                      setEnvRuntimeConfig(refreshed.envEditable || refreshed.editable || {});
                                      setEffects(refreshed.effects || {});

                                      const nextConfig =
                                        runtimeMode === "env"
                                          ? refreshed.envEditable || refreshed.editable || {}
                                          : refreshed.editable || {};

                                      setRuntimeConfig(nextConfig);
                                      setInitialRuntimeConfig(nextConfig);

                                      setSensitiveEditingEnabled(true);
                                      setSensitiveRevealMode(false);
                                    } catch (err) {
                                      setRuntimeMessage(err.message || "Failed to reveal sensitive fields");
                                    } finally {
                                      setRevealingSensitive(false);
                                    }
                                  }}
                                >
                                  {revealingSensitive ? "Revealing..." : "Reveal & enable editing"}
                                </Button>
                                <Button type="button" color="secondary" size="medium" onClick={hideSensitiveEditing}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {sensitiveEditingEnabled && (
                        <div style={{ marginTop: "var(--grid-sm)" }}>
                          <div style={{ display: "flex", gap: "var(--grid-xs)", alignItems: "center", flexWrap: "wrap" }}>
                            <small style={{ color: "var(--color-grey-600)" }}>
                              Sensitive editing enabled. Leaving a field blank will NOT update it.
                            </small>
                            <Button type="button" color="secondary" size="medium" onClick={hideSensitiveEditing}>
                              Hide again
                            </Button>
                          </div>
                        </div>
                      )}

                      <div style={{ marginTop: sensitiveEditingEnabled || sensitiveRevealMode ? "var(--grid-sm)" : "var(--grid-xs)", display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
                        {sensitiveKeys.map((key) => renderRuntimeField(key))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div style={{ marginTop: "var(--grid-sm)", display: "flex", gap: "var(--grid-xs)", alignItems: "center", flexWrap: "wrap" }}>
              <Button
                type="button"
                color="primary"
                size="medium"
                onClick={handleSaveRuntime}
                disabled={savingRuntime || !runtimeDirty}
              >
                {savingRuntime ? "Saving..." : "Save changes"}
              </Button>
              {runtimeMessage && (
                <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)", margin: 0 }}>{runtimeMessage}</p>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default SettingsPage;

