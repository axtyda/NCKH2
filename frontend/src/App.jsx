import { useState } from 'react';
import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import TitleBar from './components/layout/TitleBar';
import { Button } from './components/ui/Button';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
import SettingsPage from './pages/SettingsPage';
import { SETTINGS_ROUTE } from './constants/routes';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  );
}

function AppShell() {
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);
  const [showCheckboxDemo, setShowCheckboxDemo] = useState(false);
  const [showRadioDemo, setShowRadioDemo] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function checkHealth() {
    setLoading(true);
    setHealth({ status: null, error: null });
    try {
      const res = await fetch(apiBaseUrl + '/', { credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === 'ok') {
        setHealth({ status: 'ok', error: null });
      } else {
        setHealth({ status: null, error: data.message || `HTTP ${res.status}` });
      }
    } catch (err) {
      setHealth({ status: null, error: err.message || 'Cannot reach API at ' + apiBaseUrl });
    } finally {
      setLoading(false);
    }
  }

  const showDashboard = !showCheckboxDemo && !showRadioDemo;

  function renderMainContent() {
    if (showCheckboxDemo) {
      return <CheckboxDemo onBack={() => setShowCheckboxDemo(false)} />;
    }
    if (showRadioDemo) {
      return <RadioDemo onBack={() => setShowRadioDemo(false)} />;
    }

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100%',
          textAlign: 'center',
          padding: 'var(--grid-sm)',
        }}
      >
        <h1 style={{ fontFamily: 'var(--font-primary)' }}>Frontend — connect to API</h1>
        <p style={{ fontFamily: 'var(--font-primary)' }}>Parking Lot Management (Electron + React)</p>
        <p
          style={{
            fontFamily: 'var(--font-secondary)',
            color: 'var(--color-grey-500)',
            fontSize: '0.9rem',
          }}
        >
          API: {apiBaseUrl}
        </p>
        <div
          style={{
            display: 'flex',
            gap: 'var(--grid-xs)',
            justifyContent: 'center',
            flexWrap: 'wrap',
            marginTop: 'var(--grid-xs)',
          }}
        >
          <Button
            type="button"
            color="primary"
            size="medium"
            onClick={checkHealth}
            disabled={loading}
          >
            {loading ? 'Checking…' : 'Health check'}
          </Button>
          <Button
            type="button"
            color="secondary"
            size="medium"
            onClick={() => setShowCheckboxDemo(true)}
          >
            Checkbox Demo
          </Button>
          <Button
            type="button"
            color="secondary"
            size="medium"
            onClick={() => setShowRadioDemo(true)}
          >
            Radio Demo
          </Button>
        </div>
        {health.status === 'ok' && (
          <p style={{ color: 'var(--color-success-main)', marginTop: 'var(--grid-xs)' }}>API status: ok</p>
        )}
        {health.error && (
          <p style={{ color: 'var(--color-error-main)', marginTop: 'var(--grid-xs)' }}>{health.error}</p>
        )}
      </div>
    );
  }

  function handleOpenSettings() {
    if (!SETTINGS_ROUTE) {
      console.warn('Settings route is unavailable');
      return;
    }
    if (location.pathname === SETTINGS_ROUTE) return;
    navigate(SETTINGS_ROUTE);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', height: '100vh' }}>
      <TitleBar
        title="Parking Lot — Frontend"
        logo={logoSvg}
        onOpenSettings={handleOpenSettings}
        settingsRoute={SETTINGS_ROUTE}
        isSettingsActive={location.pathname === SETTINGS_ROUTE}
      />
      <main style={{ flex: 1, minHeight: 0, height: '100%', padding: 'var(--grid-sm)' }}>
        <Routes>
          <Route path={SETTINGS_ROUTE} element={<SettingsPage />} />
          <Route path="*" element={renderMainContent()} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
