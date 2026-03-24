import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Button, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, Paper, Chip, CircularProgress,
  Snackbar, Alert, Select, MenuItem, FormControl, InputLabel,
  IconButton, Stack, TextField, InputAdornment,
} from '@mui/material';
import { WifiHigh, WifiSlash, Plus, TrashSimple, MagnifyingGlass, GearSix } from '@phosphor-icons/react';
import AddDeviceDialog from './AddDeviceDialog';
import DeviceDetailDialog from './DeviceDetailDialog';
import { getAllDevices, deleteDevice } from '../../../services/api/deviceService';
import { getAllLots } from '../../../services/api/lotService';
import useDeviceStatus from '../../../hooks/useDeviceStatus';

const ROLE_LABELS = {
  sensor: 'Cảm biến chỗ đỗ',
  gate_controller: 'Điều khiển cổng',
  generic: 'Khác',
};

export default function DeviceManagementPage() {
  const [devices, setDevices] = useState([]);
  const [lots, setLots] = useState([]);
  const [filterLot, setFilterLot] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [detailDevice, setDetailDevice] = useState(null);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  const { isDeviceOnline } = useDeviceStatus();

  const showToast = useCallback((message, severity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  useEffect(() => {
    loadLots();
    fetchDevices();
  }, []);

  useEffect(() => {
    fetchDevices();
  }, [filterLot, filterRole]);

  async function loadLots() {
    try {
      const res = await getAllLots({ limit: 50, status: 'active' });
      setLots(res.data || []);
    } catch (err) {
      showToast(`Lỗi tải bãi xe: ${err.message}`, 'error');
    }
  }

  async function fetchDevices() {
    setLoading(true);
    try {
      const params = { limit: 100 };
      if (filterLot) params.lot_id = filterLot;
      if (filterRole) params.kind = filterRole;
      const res = await getAllDevices(params);
      setDevices(res.data || []);
    } catch (err) {
      showToast(`Lỗi tải thiết bị: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(e, deviceId) {
    e.stopPropagation();
    if (!window.confirm(`Xóa thiết bị ${deviceId}?`)) return;
    try {
      await deleteDevice(deviceId);
      showToast('Đã xóa thiết bị');
      fetchDevices();
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'error');
    }
  }

  const filtered = devices.filter((d) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (d.device_id || '').toLowerCase().includes(s) ||
      (d.name || '').toLowerCase().includes(s)
    );
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <WifiHigh size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý Thiết bị IoT
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="contained"
          startIcon={<Plus size={18} weight="bold" />}
          onClick={() => setIsAddOpen(true)}
          sx={{ textTransform: 'none' }}
        >
          Phát hiện thiết bị
        </Button>
      </Box>

      {/* Filter bar */}
      <Box sx={{ px: 3, py: 1.5, borderBottom: '1px solid', borderColor: 'grey.200', backgroundColor: '#fff', display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Bãi đỗ xe</InputLabel>
          <Select value={filterLot} label="Bãi đỗ xe" onChange={(e) => setFilterLot(e.target.value)}>
            <MenuItem value="">Tất cả</MenuItem>
            {lots.map((lot) => (
              <MenuItem key={lot.lot_id} value={lot.lot_id}>{lot.lotName}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Loại thiết bị</InputLabel>
          <Select value={filterRole} label="Loại thiết bị" onChange={(e) => setFilterRole(e.target.value)}>
            <MenuItem value="">Tất cả</MenuItem>
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <MenuItem key={k} value={k}>{v}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          size="small"
          placeholder="Tìm theo ID, tên..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: <InputAdornment position="start"><MagnifyingGlass size={16} /></InputAdornment>,
          }}
          sx={{ minWidth: 200 }}
        />
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}><CircularProgress /></Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ textAlign: 'center', pt: 6 }}>
            <WifiHigh size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
            <Typography color="text.secondary">Chưa có thiết bị nào</Typography>
            <Typography variant="caption" color="text.secondary">
              Nhấn "Thêm thiết bị" để đăng ký thiết bị mới
            </Typography>
          </Box>
        ) : (
          <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'grey.200' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'grey.50' }}>
                  <TableCell sx={{ fontWeight: 600, width: 50 }}>Kết nối</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Device ID</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Tên</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Loại</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Bãi xe / Zone</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Lần cuối kết nối</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((device) => {
                  const target = device.target || {};
                  const online = isDeviceOnline(device);
                  const lastSeen = device.mqtt?.last_seen_at;
                  const hasConfig = !!device.role && device.role !== 'generic';
                  return (
                    <TableRow
                      key={device.device_id}
                      hover
                      onClick={() => setDetailDevice(device)}
                      sx={{ cursor: 'pointer', '&:hover': { backgroundColor: 'action.hover' } }}
                    >
                      <TableCell>
                        <Box sx={{
                          width: 10, height: 10, borderRadius: '50%',
                          backgroundColor: online ? '#22C55E' : '#D1D5DB',
                          boxShadow: online ? '0 0 6px rgba(34,197,94,0.5)' : 'none',
                        }} />
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{device.device_id}</TableCell>
                      <TableCell>{device.name || <Typography variant="body2" color="text.disabled">Chưa đặt tên</Typography>}</TableCell>
                      <TableCell>
                        {hasConfig ? (
                          <Chip label={ROLE_LABELS[device.role] || device.role} size="small" variant="outlined" />
                        ) : (
                          <Chip label="Chưa cấu hình" size="small" color="warning" variant="outlined" icon={<GearSix size={14} />} />
                        )}
                      </TableCell>
                      <TableCell>
                        {target.lot_id ? (
                          <Stack spacing={0}>
                            <Typography variant="body2">{target.lot_id}</Typography>
                            {target.zone_id && <Typography variant="caption" color="text.secondary">{target.zone_id}</Typography>}
                          </Stack>
                        ) : (
                          <Typography variant="body2" color="text.disabled">—</Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {lastSeen ? new Date(lastSeen).toLocaleString('vi-VN') : <Typography variant="body2" color="text.disabled">Chưa kết nối</Typography>}
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={(e) => handleDelete(e, device.device_id)} sx={{ color: 'grey.400', '&:hover': { color: 'error.main' } }}>
                          <TrashSimple size={16} />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>

      {/* Add Dialog */}
      <AddDeviceDialog
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        isDeviceOnline={isDeviceOnline}
        onSelectDevice={(device) => {
          setIsAddOpen(false);
          setDetailDevice(device);
        }}
      />

      {/* Detail/Config Dialog */}
      <DeviceDetailDialog
        open={!!detailDevice}
        device={detailDevice}
        isOnline={detailDevice ? isDeviceOnline(detailDevice) : false}
        onClose={() => setDetailDevice(null)}
        onSaved={() => {
          setDetailDevice(null);
          showToast('Đã lưu cấu hình thiết bị');
          fetchDevices();
        }}
      />

      {/* Toast */}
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
