import { useState, useEffect } from 'react';
import TitleBar from './components/layout/TitleBar';
import AdminSidebar from './components/layout/AdminSidebar';
import { Button } from './components/ui/Button';
import { CheckboxDemo } from './pages/CheckboxDemo';
import { RadioDemo } from './pages/RadioDemo';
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
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';
import { Box } from '@mui/material';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const SELECTED_LOT_STORAGE_KEY = 'parking.selectedLotId';

function App() {
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState('home');
  const [menuExpanded, setMenuExpanded] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [selectedLotId, setSelectedLotId] = useState(() => {
    if (typeof window === 'undefined') {
      return '';
    }
    return window.localStorage.getItem(SELECTED_LOT_STORAGE_KEY) || '';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (selectedLotId) {
      window.localStorage.setItem(SELECTED_LOT_STORAGE_KEY, selectedLotId);
    } else {
      window.localStorage.removeItem(SELECTED_LOT_STORAGE_KEY);
    }
  }, [selectedLotId]);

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
        console.error("Dev AutoLogin network error:", err.message);
      } finally {
        setAuthReady(true);
      }
    }
    performAutoLogin();
  }, []);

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
        return <Dashboard />;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TitleBar
        title="Parking Lot — Frontend"
        logo={logoSvg}
        menuExpanded={menuExpanded}
        onMenuToggle={setMenuExpanded}
      />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <AdminSidebar
          expanded={menuExpanded}
          currentPage={currentPage}
          onNavigate={setCurrentPage}
        />
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundColor: '#FAFBFC' }}>
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

export default App;
