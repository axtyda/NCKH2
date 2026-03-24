import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, FormControl, InputLabel, Select, MenuItem,
  Stack, Alert, CircularProgress, Chip, Box, Typography, Divider,
} from '@mui/material';
import { FloppyDisk, WifiHigh, WifiSlash } from '@phosphor-icons/react';
import { updateDevice } from '../../../services/api/deviceService';
import { getAllLots } from '../../../services/api/lotService';
import { getZones } from '../../../services/api/zoneService';

const ROLE_OPTIONS = [
  { value: 'gate_controller', label: 'Cổng vào / Cổng ra', description: 'Điều khiển barrier cổng' },
  { value: 'sensor', label: 'Cảm biến chỗ đỗ', description: 'Phát hiện xe trên slot' },
  { value: 'generic', label: 'Khác', description: 'Thiết bị khác' },
];

export default function DeviceDetailDialog({ open, device, isOnline, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [selectedLot, setSelectedLot] = useState('');
  const [selectedZone, setSelectedZone] = useState('');
  const [lots, setLots] = useState([]);
  const [zones, setZones] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Populate form when device changes
  useEffect(() => {
    if (device && open) {
      setName(device.name || '');
      setRole(device.role || '');
      setSelectedLot(device.target?.lot_id || '');
      setSelectedZone(device.target?.zone_id || '');
      setError('');
      loadLots();
    }
  }, [device, open]);

  // Load zones when lot changes
  useEffect(() => {
    if (selectedLot) {
      loadZones(selectedLot);
    } else {
      setZones([]);
      setSelectedZone('');
    }
  }, [selectedLot]);

  async function loadLots() {
    try {
      const res = await getAllLots({ limit: 50, status: 'active' });
      setLots(res.data || []);
    } catch (err) {
      console.error('Load lots error:', err);
    }
  }

  async function loadZones(lotId) {
    try {
      const res = await getZones(lotId);
      setZones(res.data || res || []);
    } catch (err) {
      console.error('Load zones error:', err);
    }
  }

  async function handleSave() {
    if (!role) { setError('Vui lòng chọn loại thiết bị'); return; }
    setError('');
    setSaving(true);
    try {
      const target = {};
      if (selectedLot) {
        target.lot_id = selectedLot;
        if (role === 'gate_controller') target.kind = 'gate';
        else if (role === 'sensor') target.kind = 'slot';
        else target.kind = 'zone';
      }
      if (selectedZone) target.zone_id = selectedZone;

      await updateDevice(device.device_id, {
        name: name.trim() || undefined,
        role,
        target: Object.keys(target).length > 0 ? target : undefined,
      });
      onSaved();
    } catch (err) {
      setError(`Lỗi: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  if (!device) return null;

  const lastSeen = device.mqtt?.last_seen_at;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <WifiHigh size={22} weight="fill" />
        Cấu hình thiết bị
      </DialogTitle>
      <DialogContent>
        {/* Device ID header */}
        <Box sx={{ mb: 2, p: 1.5, backgroundColor: 'grey.50', borderRadius: 1, border: '1px solid', borderColor: 'grey.200' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="caption" color="text.secondary">Device ID</Typography>
              <Typography variant="body1" fontFamily="monospace" fontWeight={600}>{device.device_id}</Typography>
            </Box>
            <Chip
              icon={isOnline ? <WifiHigh size={14} weight="fill" /> : <WifiSlash size={14} />}
              label={isOnline ? 'Online' : 'Offline'}
              color={isOnline ? 'success' : 'default'}
              size="small"
              variant="outlined"
            />
          </Stack>
          {lastSeen && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
              Lần cuối kết nối: {new Date(lastSeen).toLocaleString('vi-VN')}
            </Typography>
          )}
        </Box>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Stack spacing={2.5}>
          <TextField
            label="Tên thiết bị"
            value={name}
            onChange={(e) => setName(e.target.value)}
            size="small"
            fullWidth
            placeholder="VD: Cảm biến A1, Cổng vào chính..."
          />

          <FormControl fullWidth size="small">
            <InputLabel>Loại thiết bị *</InputLabel>
            <Select value={role} label="Loại thiết bị *" onChange={(e) => setRole(e.target.value)}>
              {ROLE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  <Box>
                    <Typography variant="body2">{opt.label}</Typography>
                    <Typography variant="caption" color="text.secondary">{opt.description}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Divider sx={{ my: 1 }}>Vị trí gán</Divider>

          <FormControl fullWidth size="small">
            <InputLabel>Bãi đỗ xe</InputLabel>
            <Select value={selectedLot} label="Bãi đỗ xe" onChange={(e) => setSelectedLot(e.target.value)}>
              <MenuItem value="">— Chưa chọn —</MenuItem>
              {lots.map((lot) => (
                <MenuItem key={lot.lot_id} value={lot.lot_id}>{lot.lotName}</MenuItem>
              ))}
            </Select>
          </FormControl>

          {selectedLot && zones.length > 0 && (
            <FormControl fullWidth size="small">
              <InputLabel>Khu vực (Zone)</InputLabel>
              <Select value={selectedZone} label="Khu vực (Zone)" onChange={(e) => setSelectedZone(e.target.value)}>
                <MenuItem value="">— Chưa chọn —</MenuItem>
                {zones.map((z) => {
                  const zId = z.zone_id || z.zoneID?.toString();
                  return <MenuItem key={zId} value={zId}>{z.zoneName}</MenuItem>;
                })}
              </Select>
            </FormControl>
          )}

          {role && (
            <Alert severity="info" variant="outlined" sx={{ fontSize: '0.8rem' }}>
              {role === 'gate_controller' && 'Sau khi lưu, bạn có thể gán thiết bị này vào ô Entry/Exit trên Zone Editor.'}
              {role === 'sensor' && 'Sau khi lưu, bạn có thể gán thiết bị này vào ô Slot trên Zone Editor.'}
              {role === 'generic' && 'Thiết bị chung sẽ được gán cho Lot/Zone.'}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">Hủy</Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} /> : <FloppyDisk size={18} />}
        >
          {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
