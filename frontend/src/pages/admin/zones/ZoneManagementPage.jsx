import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Snackbar,
  Alert,
} from '@mui/material';
import { Buildings } from '@phosphor-icons/react';
import ZoneListSidebar from './ZoneListSidebar';
import ZoneEditorPanel from './ZoneEditorPanel';
import CreateZoneDialog from './CreateZoneDialog';
import { getAllLots } from '../../../services/api/lotService';
import { getZones, createZone, deleteZone } from '../../../services/api/zoneService';

function getZoneIdentifier(zone) {
  return zone?.zone_id || zone?.zoneID || '';
}

export default function ZoneManagementPage() {
  const [lots, setLots] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState('');
  
  const [zones, setZones] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);
  
  const [loadingLots, setLoadingLots] = useState(true);
  const [loadingZones, setLoadingZones] = useState(false);
  const [creating, setCreating] = useState(false);
  
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  // 1. Fetch Lots on Mount
  useEffect(() => {
    async function fetchLots() {
      try {
        const res = await getAllLots({ limit: 50, status: 'active' });
        const data = res.data || [];
        setLots(data);
        if (data.length > 0) {
          setSelectedLotId(data[0].lot_id);
        }
      } catch (err) {
        showToast(`Lỗi tảỉ dach sách bãi xe: ${err.message}`, 'error');
      } finally {
        setLoadingLots(false);
      }
    }
    fetchLots();
  }, []);

  // 2. Fetch Zones when Lot changes
  useEffect(() => {
    if (!selectedLotId) return;
    setZones([]);
    setSelectedZone(null);
    fetchZones(selectedLotId);
  }, [selectedLotId]);

  async function fetchZones(lotId, options = {}) {
    const { selectedZoneId = '' } = options;
    setLoadingZones(true);
    try {
      const res = await getZones(lotId);
      const nextZones = res.data || [];
      setZones(nextZones);
      if (!selectedZoneId) {
        setSelectedZone(null);
        return;
      }
      const matchedZone = nextZones.find((zone) => getZoneIdentifier(zone) === selectedZoneId) || null;
      setSelectedZone(matchedZone);
    } catch (err) {
      setZones([]);
      setSelectedZone(null);
      showToast(`Lỗi tảỉ dach sách khu vực: ${err.message}`, 'error');
    } finally {
      setLoadingZones(false);
    }
  }

  function showToast(message, severity = 'success') {
    setToast({ open: true, message, severity });
  }

  const handleCreateZone = async (data) => {
    if (!selectedLotId) return;
    setCreating(true);
    try {
      const res = await createZone(selectedLotId, data);
      const createdZone = res?.data || null;
      const createdZoneId = getZoneIdentifier(createdZone);
      showToast('Tạo khu vực thành công');
      setIsCreateOpen(false);
      if (createdZoneId) {
        setSelectedZone(createdZone);
        await fetchZones(selectedLotId, { selectedZoneId: createdZoneId });
      } else {
        await fetchZones(selectedLotId);
      }
    } catch (err) {
      showToast(`Lỗi tạo khu vực: ${err.message}`, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteZone = async (zoneId) => {
    if (!selectedLotId) return;
    try {
      const currentSelectedZoneId = getZoneIdentifier(selectedZone);
      const nextSelectedZoneId = currentSelectedZoneId && currentSelectedZoneId !== zoneId
        ? currentSelectedZoneId
        : '';
      await deleteZone(selectedLotId, zoneId);
      showToast('Xóa khu vực thành công');
      await fetchZones(
        selectedLotId,
        nextSelectedZoneId ? { selectedZoneId: nextSelectedZoneId } : {}
      );
    } catch (err) {
      showToast(`Lỗi xóa khu vực: ${err.message}`, 'error');
      throw err; // Re-throw to dialogue so it stops deleting state
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Top Bar for Lot Selection */}
      <Box
        sx={{
          px: 3,
          py: 2,
          borderBottom: '1px solid',
          borderColor: 'grey.300',
          backgroundColor: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          gap: 3,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <Buildings size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý Khu vực & Bố cục đỗ xe
          </Typography>
        </Box>

        <Box sx={{ flex: 1 }} />

        {loadingLots ? (
          <CircularProgress size={24} />
        ) : (
          <FormControl size="small" sx={{ minWidth: 250 }}>
            <InputLabel id="lot-select-label">Bãi đỗ xe</InputLabel>
            <Select
              labelId="lot-select-label"
              value={selectedLotId}
              label="Bãi đỗ xe"
              onChange={(e) => setSelectedLotId(e.target.value)}
            >
              {lots.map((lot) => (
                <MenuItem key={lot.lot_id} value={lot.lot_id}>
                  {lot.lotName}
                </MenuItem>
              ))}
              {lots.length === 0 && <MenuItem disabled>Không có bãi đỗ xe nào</MenuItem>}
            </Select>
          </FormControl>
        )}
      </Box>

      {/* Main Content Split */}
      <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <ZoneListSidebar
          zones={zones}
          selectedZoneId={selectedZone?.zone_id || selectedZone?.zoneID}
          onSelectZone={setSelectedZone}
          onCreateClick={() => setIsCreateOpen(true)}
          onDeleteZone={handleDeleteZone}
          loading={loadingZones}
        />

        {selectedLotId ? (
          <ZoneEditorPanel
            lotId={selectedLotId}
            zone={selectedZone}
            onUpdateEnd={(zoneId) =>
              fetchZones(selectedLotId, {
                selectedZoneId: zoneId || getZoneIdentifier(selectedZone),
              })
            }
          />
        ) : (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Typography color="text.secondary">Vui lòng chọn hoặc tạo bãi đỗ xe trước.</Typography>
          </Box>
        )}
      </Box>

      <CreateZoneDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateZone}
        loading={creating}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast({ ...toast, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast({ ...toast, open: false })}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
