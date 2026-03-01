import { useState } from 'react';
import TitleBar from './components/layout/TitleBar';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

function App() {
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <TitleBar title="Parking Lot — Frontend" logo={logoSvg} />
      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--grid-sm)' }}>
    <div style={{ textAlign: 'center', padding: 'var(--grid-sm)' }}>
      <h1 style={{ fontFamily: 'var(--font-primary)' }}>Frontend — connect to API</h1>
      <p style={{ fontFamily: 'var(--font-primary)' }}>Parking Lot Management (Electron + React)</p>
      <p style={{ color: 'var(--color-grey-500)', fontFamily: 'var(--font-secondary)', fontSize: '0.9rem' }}>API: {apiBaseUrl}</p>
      <button
        type="button"
        onClick={checkHealth}
        disabled={loading}
        style={{
          marginTop: 'var(--grid-xs)',
          padding: '0.5rem 1rem',
          background: 'var(--color-primary-main)',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          fontFamily: 'var(--font-primary)',
          cursor: loading ? 'not-allowed' : 'pointer',
        }}
      >
        {loading ? 'Checking…' : 'Health check'}
      </button>
      {health.status === 'ok' && <p style={{ color: 'var(--color-success-main)', marginTop: 'var(--grid-xs)' }}>API status: ok</p>}
      {health.error && <p style={{ color: 'var(--color-error-main)', marginTop: 'var(--grid-xs)' }}>{health.error}</p>}
    </div>
      </main>
    </div>
  );
}

export default App;
