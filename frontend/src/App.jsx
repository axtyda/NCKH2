import { useEffect, useState } from 'react';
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
import LotManagementPage from './pages/admin/lots/LotManagementPage';
import GateControlPage from './pages/GateControlPage';
import logoSvg from './assets/Logo_Dai_hoc_Can_Tho.svg';
import { Box } from '@mui/material';

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const SELECTED_LOT_STORAGE_KEY = 'parking.selectedLotId';

function App() {
  const [health, setHealth] = useState({ status: null, error: null });
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState('home'); // 'home', 'zones', 'checkbox', 'radio'
  const [menuExpanded, setMenuExpanded] = useState(true);
  const [selectedLotId, setSelectedLotId] = useState(() => {
    if (typeof window === 'undefined') {
      return '';
    }
    return window.localStorage.getItem(SELECTED_LOT_STORAGE_KEY) || '';
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (selectedLotId) {
      window.localStorage.setItem(SELECTED_LOT_STORAGE_KEY, selectedLotId);
      return;
    }
    window.localStorage.removeItem(SELECTED_LOT_STORAGE_KEY);
  }, [selectedLotId]);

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
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
            <div style={{ textAlign: 'center' }}>
              <h1 style={{ fontFamily: 'var(--font-primary)' }}>Frontend — connect to API</h1>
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
                  onClick={() => setCurrentPage('checkbox')}
                >
                  Checkbox Demo
                </Button>
                <Button
                  type="button"
                  color="secondary"
                  size="medium"
                  onClick={() => setCurrentPage('radio')}
                >
                  Radio Demo
                </Button>
              </div>
              {health.status === 'ok' && <p style={{ color: 'var(--color-success-main)', marginTop: 'var(--grid-xs)' }}>API status: ok</p>}
              {health.error && <p style={{ color: 'var(--color-error-main)', marginTop: 'var(--grid-xs)' }}>{health.error}</p>}
            </div>
          </Box>
        );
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
