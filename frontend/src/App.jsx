import { useState, useEffect } from 'react';
import TitleBar from './components/layout/TitleBar';
import { Button } from './components/ui';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
import UserManagement from './pages/admin/UserManagement';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

function App() {
  const [currentView, setCurrentView] = useState('home'); // home, userManagement, checkbox, radio
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  // Auto-login to backend for development using seedAdmin credentials
  useEffect(() => {
    async function performAutoLogin() {
      try {
        const res = await fetch(apiBaseUrl + '/api/admins/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_name: 'admin', password: 'admin123' })
        });
        const data = await res.json();
        if (data.success) {
          localStorage.setItem('token', data.data.token);
          localStorage.setItem('currentUser', JSON.stringify(data.data));
        } else {
          console.error("Dev AutoLogin failed:", data.message);
        }
      } catch (err) {
        console.error("Dev AutoLogin network error:", err);
      } finally {
        setAuthReady(true);
      }
    }
    performAutoLogin();
  }, []);

  if (!authReady) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-primary)' }}>
        Authenticating development mode...
      </div>
    );
  }

  if (currentView === 'userManagement') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <TitleBar title="Parking Lot — User Management" logo={logoSvg} />
        <main style={{ flex: 1, overflow: 'auto' }}>
          <UserManagement />
        </main>
      </div>
    );
  }

  if (currentView === 'checkboxDemo') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <TitleBar title="Parking Lot — Frontend" logo={logoSvg} />
        <main style={{ flex: 1, overflow: 'auto' }}>
          <CheckboxDemo onBack={() => setCurrentView('home')} />
        </main>
      </div>
    );
  }

  if (currentView === 'radioDemo') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <TitleBar title="Parking Lot — Frontend" logo={logoSvg} />
        <main style={{ flex: 1, overflow: 'auto' }}>
          <RadioDemo onBack={() => setCurrentView('home')} />
        </main>
      </div>
    );
  }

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
          <h1 style={{ fontFamily: 'var(--font-primary)' }}>Frontend — Development Mode</h1>
          <p style={{ fontFamily: 'var(--font-primary)' }}>Parking Lot Management (Electron + React)</p>
          <p style={{ color: 'var(--color-grey-500)', fontFamily: 'var(--font-secondary)', fontSize: '0.9rem' }}>API: {apiBaseUrl}</p>
          
          <div style={{ display: 'flex', gap: 'var(--grid-xs)', justifyContent: 'center', flexWrap: 'wrap', marginTop: 'var(--grid-xs)' }}>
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
              onClick={() => setCurrentView('userManagement')}
            >
              User Management
            </Button>
            
            <Button
              type="button"
              color="secondary"
              size="medium"
              onClick={() => setCurrentView('checkboxDemo')}
            >
              Checkbox Demo
            </Button>
            
            <Button
              type="button"
              color="secondary"
              size="medium"
              onClick={() => setCurrentView('radioDemo')}
            >
              Radio Demo
            </Button>
          </div>
          
          {health.status === 'ok' && <p style={{ color: 'var(--color-success-main)', marginTop: 'var(--grid-xs)' }}>API status: ok</p>}
          {health.error && <p style={{ color: 'var(--color-error-main)', marginTop: 'var(--grid-xs)' }}>{health.error}</p>}
        </div>
      </main>
    </div>
  );
}

export default App;
