import { useState } from 'react';
import TitleBar from './components/layout/TitleBar';
import { AdminLayout } from './components/layout/AdminLayout';
import { Button } from './components/ui/Button';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

function App() {
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);
  const [showCheckboxDemo, setShowCheckboxDemo] = useState(false);
  const [showRadioDemo, setShowRadioDemo] = useState(false);
  const [activeNavId, setActiveNavId] = useState('dashboard');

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

  function handleNavigate(id) {
    setActiveNavId(id);
    setShowCheckboxDemo(false);
    setShowRadioDemo(false);
  }

  function renderMainContent() {
    if (showCheckboxDemo) {
      return <CheckboxDemo onBack={() => setShowCheckboxDemo(false)} />;
    }
    if (showRadioDemo) {
      return <RadioDemo onBack={() => setShowRadioDemo(false)} />;
    }

    if (activeNavId === 'dashboard') {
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
              color: 'var(--color-grey-500)',
              fontFamily: 'var(--font-secondary)',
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

    const titles = {
      'zones-layout': 'Zones & layout',
      devices: 'Devices',
      users: 'Users',
      membership: 'Membership',
      'rate-pricing': 'Rate/pricing',
      'session-operations': 'Session/Operations',
    };

    const title = titles[activeNavId] || 'Coming soon';

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
          minHeight: '100%',
          padding: 'var(--grid-sm)',
          gap: 'var(--grid-xs)',
        }}
      >
        <h1 style={{ fontFamily: 'var(--font-primary)', fontSize: '1.4rem' }}>{title}</h1>
        <p
          style={{
            fontFamily: 'var(--font-secondary)',
            color: 'var(--color-grey-500)',
            maxWidth: 480,
          }}
        >
          This page is not implemented yet. It is wired to the sidebar navigation so flows can be
          connected once the backend and detailed designs are ready.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', height: '100vh' }}>
      <TitleBar title="Parking Lot — Frontend" logo={logoSvg} />
      <main style={{ flex: 1, minHeight: 0, height: '100%' }}>
        <AdminLayout activeNavId={activeNavId} onNavigate={handleNavigate}>
          {renderMainContent()}
        </AdminLayout>
      </main>
    </div>
  );
}

export default App;
