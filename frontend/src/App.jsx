import { useEffect, useMemo, useState } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import TitleBar from './components/layout/TitleBar';
import { Button } from './components/ui/Button';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
import SettingsPage from './pages/SettingsPage';
import AdminLoginPage from './pages/AdminLoginPage';
import { LOGIN_ROUTE, SETTINGS_ROUTE } from './constants/routes';
import {
  clearAdminSession,
  getAdminAccessToken,
  getCurrentUserRole,
  loginAdmin,
  setUnauthorizedHandler,
} from './services/adminAuthService';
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
  const [authLoading, setAuthLoading] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showCheckboxDemo, setShowCheckboxDemo] = useState(false);
  const [showRadioDemo, setShowRadioDemo] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isLoginRoute = location.pathname === LOGIN_ROUTE;

  useEffect(() => {
    const token = getAdminAccessToken();
    const role = getCurrentUserRole();
    const isAdmin = Boolean(token) && role === 'admin';
    setIsAuthenticated(isAdmin);

    if (import.meta.env.MODE !== 'production') {
      console.debug('admin-auth.session.bootstrap', {
        hasToken: Boolean(token),
        role,
        isAdmin,
      });
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (import.meta.env.MODE !== 'production') {
        console.debug('admin-auth.session.expired');
      }
      setIsAuthenticated(false);
      navigate(LOGIN_ROUTE, { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  useEffect(() => {
    if (!isAuthenticated && !isLoginRoute) {
      if (import.meta.env.MODE !== 'production') {
        console.debug('admin-auth.guard.deny', { path: location.pathname });
      }
      navigate(LOGIN_ROUTE, { replace: true });
      return;
    }
    if (isAuthenticated && isLoginRoute) {
      if (import.meta.env.MODE !== 'production') {
        console.debug('admin-auth.guard.allow', { path: SETTINGS_ROUTE });
      }
      navigate(SETTINGS_ROUTE, { replace: true });
    }
  }, [isAuthenticated, isLoginRoute, location.pathname, navigate]);

  const settingsEnabled = useMemo(() => isAuthenticated, [isAuthenticated]);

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
    if (!isAuthenticated) {
      return null;
    }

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
    if (!isAuthenticated) return;
    if (!SETTINGS_ROUTE) {
      console.warn('Settings route is unavailable');
      return;
    }
    if (location.pathname === SETTINGS_ROUTE) return;
    navigate(SETTINGS_ROUTE);
  }

  async function handleAdminLogin(payload) {
    setAuthLoading(true);
    try {
      await loginAdmin(payload);
      setIsAuthenticated(true);
      navigate(SETTINGS_ROUTE, { replace: true });
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    clearAdminSession();
    setIsAuthenticated(false);
    setShowCheckboxDemo(false);
    setShowRadioDemo(false);
    navigate(LOGIN_ROUTE, { replace: true });
    if (import.meta.env.MODE !== 'production') {
      console.debug('admin-auth.logout');
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        minHeight: 0,
        overflow: 'hidden', // Keep the scroll inside <main> so the custom title bar never moves.
      }}
    >
      <TitleBar
        title="Parking Lot — Frontend"
        logo={logoSvg}
        onOpenSettings={handleOpenSettings}
        settingsRoute={settingsEnabled ? SETTINGS_ROUTE : ''}
        isSettingsActive={settingsEnabled && location.pathname === SETTINGS_ROUTE}
      />
      <main
        style={{
          flex: 1,
          minHeight: 0,
          height: '100%',
          padding: 'var(--grid-sm)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
        }}
      >
        {isAuthenticated ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--grid-xs)' }}>
            <Button type="button" color="secondary" size="medium" onClick={handleLogout}>
              Sign out
            </Button>
          </div>
        ) : null}
        <Routes>
          <Route
            path={LOGIN_ROUTE}
            element={
              isAuthenticated ? (
                <Navigate to={SETTINGS_ROUTE} replace />
              ) : (
                <AdminLoginPage onLogin={handleAdminLogin} loading={authLoading} />
              )
            }
          />
          <Route
            path={SETTINGS_ROUTE}
            element={isAuthenticated ? <SettingsPage /> : <Navigate to={LOGIN_ROUTE} replace />}
          />
          <Route
            path="*"
            element={isAuthenticated ? renderMainContent() : <Navigate to={LOGIN_ROUTE} replace />}
          />
        </Routes>
      </main>
    </div>
  );
}

export default App;
