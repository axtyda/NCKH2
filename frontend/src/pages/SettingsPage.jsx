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

function SettingsPage() {
  const [personalTheme, setPersonalTheme] = useState("system");
  const [initialPersonalTheme, setInitialPersonalTheme] = useState("system");
  const [runtimeConfig, setRuntimeConfig] = useState({});
  const [initialRuntimeConfig, setInitialRuntimeConfig] = useState({});
  const [effects, setEffects] = useState({});
  const [loading, setLoading] = useState(true);
  const [personalMessage, setPersonalMessage] = useState("");
  const [runtimeMessage, setRuntimeMessage] = useState("");
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingRuntime, setSavingRuntime] = useState(false);

  const role = useMemo(() => getCurrentUserRole(), []);
  const isAdmin = role === "admin";
  const personalDirty = personalTheme !== initialPersonalTheme;
  const runtimeDirty = JSON.stringify(runtimeConfig) !== JSON.stringify(initialRuntimeConfig);

  useEffect(() => {
    let mounted = true;
    async function load() {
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
          setRuntimeConfig(runtime.editable);
          setInitialRuntimeConfig(runtime.editable);
          setEffects(runtime.effects || {});
        }
      } catch (err) {
        if (!mounted) return;
        setPersonalMessage(err.message || "Failed to load settings");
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
    setSavingPersonal(true);
    setPersonalMessage("");
    try {
      const saved = await updateMySettings({ theme: personalTheme });
      setPersonalTheme(saved.theme || "system");
      setInitialPersonalTheme(saved.theme || "system");
      setPersonalMessage("Personal settings saved.");
    } catch (err) {
      setPersonalMessage(err.message || "Failed to save personal settings");
    } finally {
      setSavingPersonal(false);
    }
  }

  async function handleSaveRuntime() {
    setSavingRuntime(true);
    setRuntimeMessage("");
    try {
      const payload = {};
      for (const key of RUNTIME_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(runtimeConfig, key)) continue;
        if (runtimeConfig[key] !== initialRuntimeConfig[key]) {
          payload[key] = coerceRuntimeInput(key, runtimeConfig[key]);
        }
      }

      if (Object.keys(payload).length === 0) {
        setRuntimeMessage("No system config changes to save.");
        return;
      }

      const result = await patchRuntimeConfig(payload);
      setInitialRuntimeConfig(runtimeConfig);
      if (result.requires_auth_reconfirm?.length) {
        setRuntimeMessage(`Saved. Auth re-confirm required for: ${result.requires_auth_reconfirm.join(", ")}`);
      } else if (result.requires_restart?.length) {
        setRuntimeMessage(`Saved. Restart required for: ${result.requires_restart.join(", ")}`);
      } else {
        setRuntimeMessage("System config saved.");
      }
    } catch (err) {
      setRuntimeMessage(err.message || "Failed to save runtime config");
    } finally {
      setSavingRuntime(false);
    }
  }

  function updateRuntimeField(key, value) {
    setRuntimeConfig((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--grid-sm)", minHeight: "100%", padding: "var(--grid-sm)" }}>
      <h1 style={{ fontFamily: "var(--font-primary)" }}>Settings</h1>
      <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-500)" }}>
        Manage personal theme preference and runtime system configuration.
      </p>

      {loading && <p style={{ fontFamily: "var(--font-secondary)" }}>Loading settings...</p>}

      <section style={{ border: "1px solid var(--color-grey-300)", borderRadius: 12, padding: "var(--grid-sm)" }}>
        <h2 style={{ fontFamily: "var(--font-primary)", marginTop: 0 }}>Personal Config</h2>
        <label style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 280 }}>
          <span style={{ fontFamily: "var(--font-secondary)" }}>Theme</span>
          <select
            aria-label="Theme"
            value={personalTheme}
            onChange={(e) => setPersonalTheme(e.target.value)}
            style={{ padding: 10, borderRadius: 8, border: "1px solid var(--color-grey-400)" }}
          >
            {THEME_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
        <div style={{ marginTop: "var(--grid-xs)", display: "flex", gap: "var(--grid-xs)", alignItems: "center" }}>
          <Button
            type="button"
            color="primary"
            size="medium"
            onClick={handleSavePersonal}
            disabled={savingPersonal || !personalDirty}
          >
            {savingPersonal ? "Saving..." : "Save changes"}
          </Button>
          {personalMessage && (
            <p style={{ fontFamily: "var(--font-secondary)", color: "var(--color-grey-600)", margin: 0 }}>{personalMessage}</p>
          )}
        </div>
      </section>

      {isAdmin && (
        <section style={{ border: "1px solid var(--color-grey-300)", borderRadius: 12, padding: "var(--grid-sm)" }}>
          <h2 style={{ fontFamily: "var(--font-primary)", marginTop: 0 }}>System Runtime Config (Admin)</h2>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            {RUNTIME_KEYS.filter((k) => Object.prototype.hasOwnProperty.call(runtimeConfig, k)).map((key) => {
              const meta = RUNTIME_FIELD_META[key];
              const value = runtimeConfig[key];
              const effect = effects[key];

              if (meta.type === "boolean") {
                return (
                  <label key={key} style={{ display: "flex", gap: 10, alignItems: "center", fontFamily: "var(--font-secondary)" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(e) => updateRuntimeField(key, e.target.checked)}
                    />
                    <span>{meta.label}</span>
                    {effect && <small style={{ color: "var(--color-grey-500)" }}>({effect})</small>}
                  </label>
                );
              }

              if (meta.type === "select") {
                return (
                  <label key={key} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
                    <select
                      aria-label={meta.label}
                      value={String(value)}
                      onChange={(e) => updateRuntimeField(key, e.target.value)}
                      style={{ padding: 10, borderRadius: 8, border: "1px solid var(--color-grey-400)" }}
                    >
                      {meta.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {effect && <small style={{ color: "var(--color-grey-500)" }}>Effect: {effect}</small>}
                  </label>
                );
              }

              return (
                <label key={key} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span style={{ fontFamily: "var(--font-secondary)" }}>{meta.label}</span>
                  <input
                    aria-label={meta.label}
                    type="number"
                    value={String(value)}
                    onChange={(e) => updateRuntimeField(key, e.target.value)}
                    style={{ padding: 10, borderRadius: 8, border: "1px solid var(--color-grey-400)" }}
                  />
                  {effect && <small style={{ color: "var(--color-grey-500)" }}>Effect: {effect}</small>}
                </label>
              );
            })}
          </div>

          <div style={{ marginTop: "var(--grid-sm)", display: "flex", gap: "var(--grid-xs)", alignItems: "center" }}>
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
  );
}

export default SettingsPage;

