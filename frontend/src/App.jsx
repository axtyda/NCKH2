import { useEffect, useMemo, useState } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import TitleBar from './components/layout/TitleBar';
import AdminSidebar from './components/layout/AdminSidebar';
import { Button } from './components/ui/Button';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
import SettingsPage from './pages/SettingsPage';
import AdminLoginPage from './pages/AdminLoginPage';
import ZoneManagementPage from './pages/admin/zones/ZoneManagementPage';
import CardManagementPage from './pages/admin/cards/CardManagementPage';
import DeviceManagementPage from './pages/admin/devices/DeviceManagementPage';
import SessionPage from './pages/admin/sessions/SessionPage';
import AuditLogPage from './pages/admin/auditlog/AuditLogPage';
import UserManagement from './pages/admin/user-management/UserManagement';
import Dashboard from './pages/admin/dashboard/Dashboard';
import MembershipManagementPage from './pages/admin/memberships/MembershipManagementPage';
import LotManagementPage from './pages/admin/lots/LotManagementPage';
import GateControlPage from './pages/GateControlPage';
import { LOGIN_ROUTE, SETTINGS_ROUTE } from './constants/routes';
import {
  clearAdminSession,
  getAdminAccessToken,
  getCurrentUserRole,
  loginAdmin,
  setUnauthorizedHandler,
} from './services/adminAuthService';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';
import { Box } from '@mui/material';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const SELECTED_LOT_STORAGE_KEY = 'parking.selectedLotId';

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

  const [currentPage, setCurrentPage] = useState('home');
  const [menuExpanded, setMenuExpanded] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [selectedLotId, setSelectedLotId] = useState(() => {
    if (typeof window === 'undefined') {
      return '';
    }
    return window.localStorage.getItem(SELECTED_LOT_STORAGE_KEY) || '';
  });

  const navigate = useNavigate();
  const location = useLocation();
  const isLoginRoute = location.pathname === LOGIN_ROUTE;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (selectedLotId) {
      window.localStorage.setItem(SELECTED_LOT_STORAGE_KEY, selectedLotId);
    } else {
      window.localStorage.removeItem(SELECTED_LOT_STORAGE_KEY);
    }
  }, [selectedLotId]);

  // Initial auth check from local storage (HEAD)
  useEffect(() => {
    const token = getAdminAccessToken();
    const role = getCurrentUserRole();
    const isAdmin = Boolean(token) && role === 'admin';
    setIsAuthenticated(isAdmin);
    if (isAdmin) setAuthReady(true);
  }, []);

  // Auto-login to backend for development using seedAdmin credentials (before-merge-main)
  useEffect(() => {
    async function performAutoLogin() {
      if (getAdminAccessToken()) {
        setAuthReady(true);
        return; // already have token
      }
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
          setIsAuthenticated(true);
        } else {
          console.error("Dev AutoLogin failed:", data.message);
        }
      } catch (err) {
        console.error("Dev AutoLogin network error:", err.message);
      } finally {
        setAuthReady(true);
      }
    }
    performAutoLogin();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setIsAuthenticated(false);
      navigate(LOGIN_ROUTE, { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated && !isLoginRoute) {
      navigate(LOGIN_ROUTE, { replace: true });
      return;
    }
    if (isAuthenticated && isLoginRoute) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, isLoginRoute, location.pathname, navigate, authReady]);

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

  const renderContent = () => {
    if (!authReady) {
      return (
        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
          Authenticating development mode...
        </Box>
      );
    }

    if (showCheckboxDemo) return <CheckboxDemo onBack={() => setShowCheckboxDemo(false)} />;
    if (showRadioDemo) return <RadioDemo onBack={() => setShowRadioDemo(false)} />;

    switch (currentPage) {
      case 'checkbox':
        return <CheckboxDemo onBack={() => setCurrentPage('home')} />;
      case 'radio':
        return <RadioDemo onBack={() => setCurrentPage('home')} />;
      case 'lots':
        return <LotManagementPage />;
      case 'zones':
        return <ZoneManagementPage />;
      case 'cards':
        return <CardManagementPage />;
      case 'devices':
        return <DeviceManagementPage />;
      case 'sessions':
        return (
          <SessionPage
            selectedLotId={selectedLotId}
            onSelectedLotChange={setSelectedLotId}
          />
        );
      case 'auditlog':
        return <AuditLogPage />;
      case 'memberships':
        return <MembershipManagementPage />;
      case 'users':
        return <UserManagement />;
      case 'gate-control':
        return (
          <GateControlPage
            selectedLotId={selectedLotId}
            onSelectedLotChange={setSelectedLotId}
          />
        );
      case 'home':
      default:
        return (
          <>
            <Dashboard />
            <div style={{ padding: '20px', textAlign: 'center' }}>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <Button type="button" color="primary" size="medium" onClick={checkHealth} disabled={loading}>
                  {loading ? 'Checking…' : 'Health check API'}
                </Button>
                <Button type="button" color="secondary" size="medium" onClick={() => setShowCheckboxDemo(true)}>
                  Checkbox Demo
                </Button>
                <Button type="button" color="secondary" size="medium" onClick={() => setShowRadioDemo(true)}>
                  Radio Demo
                </Button>
              </div>
              {health.status === 'ok' && (
                <p style={{ color: 'var(--color-success-main)', marginTop: '8px' }}>API status: ok</p>
              )}
              {health.error && (
                <p style={{ color: 'var(--color-error-main)', marginTop: '8px' }}>{health.error}</p>
              )}
            </div>
          </>
        );
    }
  };

  function handleOpenSettings() {
    if (!isAuthenticated) return;
    if (!SETTINGS_ROUTE) return;
    if (location.pathname === SETTINGS_ROUTE) return;
    navigate(SETTINGS_ROUTE);
  }

  async function handleAdminLogin(payload) {
    setAuthLoading(true);
    try {
      await loginAdmin(payload);
      setIsAuthenticated(true);
      navigate('/', { replace: true });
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
  }

  const MainLayout = () => (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <AdminSidebar
        expanded={menuExpanded}
        currentPage={currentPage}
        onNavigate={setCurrentPage}
      />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundColor: '#FAFBFC' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '16px 24px 0', backgroundColor: '#FAFBFC' }}>
          <Button type="button" color="secondary" size="medium" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {renderContent()}
        </div>
      </main>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TitleBar
        title="Parking Lot — Frontend"
        logo={logoSvg}
        menuExpanded={menuExpanded}
        onMenuToggle={setMenuExpanded}
        onOpenSettings={handleOpenSettings}
        settingsRoute={settingsEnabled ? SETTINGS_ROUTE : ''}
        isSettingsActive={settingsEnabled && location.pathname === SETTINGS_ROUTE}
      />
      <Routes>
        <Route
          path={LOGIN_ROUTE}
          element={
            isAuthenticated ? (
              <Navigate to="/" replace />
            ) : (
              <main style={{ flex: 1, overflowY: 'auto' }}>
                <AdminLoginPage onLogin={handleAdminLogin} loading={authLoading} />
              </main>
            )
          }
        />
        <Route
          path={SETTINGS_ROUTE}
          element={isAuthenticated ? <main style={{ flex: 1, overflowY: 'auto' }}><SettingsPage /></main> : <Navigate to={LOGIN_ROUTE} replace />}
        />
        <Route
          path="*"
          element={isAuthenticated ? <MainLayout /> : <Navigate to={LOGIN_ROUTE} replace />}
        />
      </Routes>
    </div>
  );
}

export default App;
