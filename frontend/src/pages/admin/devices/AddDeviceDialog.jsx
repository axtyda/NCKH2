import { useState, useEffect, useCallback } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Stack, Alert, CircularProgress, Box, Typography,
  List, ListItemButton, ListItemText, ListItemIcon, Chip,
  Divider, IconButton, Tooltip,
} from '@mui/material';
import { WifiHigh, WifiSlash, ArrowClockwise, Plus, Desktop } from '@phosphor-icons/react';
import { getAllDevices } from '../../../services/api/deviceService';

/**
 * AddDeviceDialog — shows auto-discovered devices from the server.
 * Devices appear here when they connect via MQTT for the first time.
 * User selects a device → closes dialog → DeviceDetailDialog opens for configuration.
 */
export default function AddDeviceDialog({ open, onClose, onSelectDevice, isDeviceOnline }) {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch unconfigured/discovered devices from server
  const fetchDiscoveredDevices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAllDevices({ limit: 200 });
      const all = res.data || [];
      // Show devices that are "discovered" (have config.discovered=true and no role set, or role=generic)
      // These are devices that connected via MQTT but haven't been configured by admin
      const unconfigured = all.filter(d => {
        const isDiscovered = d.config?.discovered === true;
        const hasNoRole = !d.role || d.role === 'generic';
        const hasNoTarget = !d.target?.lot_id;
        return isDiscovered || (hasNoRole && hasNoTarget);
      });
      setDevices(unconfigured);
    } catch (err) {
      setError(`Lỗi tải danh sách thiết bị: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchDiscoveredDevices();
    }
  }, [open, fetchDiscoveredDevices]);

  // Parse MQTT payload info for display
  function getDeviceInfo(device) {
    const info = {};
    // Try to parse config for discovery metadata
    if (device.config) {
      if (device.config.mac) info.mac = device.config.mac;
      if (device.config.ip) info.ip = device.config.ip;
      if (device.config.firmware) info.firmware = device.config.firmware;
      if (device.config.device_type) info.device_type = device.config.device_type;
    }
    // Also try last_message
    if (device.mqtt?.last_message) {
      try {
        const msg = JSON.parse(device.mqtt.last_message);
        if (msg.mac && !info.mac) info.mac = msg.mac;
        if (msg.ip && !info.ip) info.ip = msg.ip;
        if (msg.firmware && !info.firmware) info.firmware = msg.firmware;
        if (msg.device_type && !info.device_type) info.device_type = msg.device_type;
      } catch (_) {}
    }
    return info;
  }

  function handleSelect(device) {
    onSelectDevice(device);
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Desktop size={22} weight="fill" />
        Thiết bị IoT đã phát hiện
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Làm mới danh sách">
          <IconButton size="small" onClick={fetchDiscoveredDevices} disabled={loading}>
            <ArrowClockwise size={18} className={loading ? 'spin' : ''} />
          </IconButton>
        </Tooltip>
      </DialogTitle>
      <DialogContent sx={{ px: 0, pb: 0 }}>
        <Alert severity="info" variant="outlined" sx={{ mx: 3, mb: 2, fontSize: '0.8rem' }}>
          Danh sách bên dưới hiển thị các thiết bị IoT đã tự kết nối với server qua MQTT nhưng chưa 
          được cấu hình. Chọn một thiết bị để tiến hành cấu hình (tên, loại, vị trí).
        </Alert>

        {error && <Alert severity="error" sx={{ mx: 3, mb: 2 }}>{error}</Alert>}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={32} />
          </Box>
        ) : devices.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 4, px: 3 }}>
            <WifiSlash size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 12 }} />
            <Typography color="text.secondary" variant="body2" sx={{ mb: 1 }}>
              Chưa phát hiện thiết bị mới nào
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Đảm bảo thiết bị IoT đã được cấp điện và kết nối tới MQTT broker. 
              Khi thiết bị gửi tín hiệu, nó sẽ tự động xuất hiện ở đây.
            </Typography>
          </Box>
        ) : (
          <List disablePadding>
            {devices.map((device, idx) => {
              const online = isDeviceOnline ? isDeviceOnline(device) : false;
              const info = getDeviceInfo(device);
              const lastSeen = device.mqtt?.last_seen_at;

              return (
                <Box key={device.device_id}>
                  {idx > 0 && <Divider />}
                  <ListItemButton
                    onClick={() => handleSelect(device)}
                    sx={{ px: 3, py: 1.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <Box sx={{
                        width: 12, height: 12, borderRadius: '50%',
                        backgroundColor: online ? '#22C55E' : '#D1D5DB',
                        boxShadow: online ? '0 0 6px rgba(34,197,94,0.5)' : 'none',
                      }} />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Typography variant="body2" fontFamily="monospace" fontWeight={600}>
                            {device.device_id}
                          </Typography>
                          <Chip
                            label={online ? 'Online' : 'Offline'}
                            color={online ? 'success' : 'default'}
                            size="small"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Stack>
                      }
                      secondary={
                        <Stack spacing={0.25} sx={{ mt: 0.5 }}>
                          {info.device_type && (
                            <Typography variant="caption" color="text.secondary">
                              Loại: {info.device_type}
                            </Typography>
                          )}
                          {info.mac && (
                            <Typography variant="caption" color="text.secondary">
                              MAC: {info.mac}
                            </Typography>
                          )}
                          {info.ip && (
                            <Typography variant="caption" color="text.secondary">
                              IP: {info.ip}
                            </Typography>
                          )}
                          {info.firmware && (
                            <Typography variant="caption" color="text.secondary">
                              Firmware: {info.firmware}
                            </Typography>
                          )}
                          {lastSeen && (
                            <Typography variant="caption" color="text.secondary">
                              Kết nối lần cuối: {new Date(lastSeen).toLocaleString('vi-VN')}
                            </Typography>
                          )}
                          {!info.mac && !info.ip && !info.device_type && !info.firmware && (
                            <Typography variant="caption" color="text.secondary">
                              Đã phát hiện qua MQTT • Chưa có thông tin chi tiết
                            </Typography>
                          )}
                        </Stack>
                      }
                    />
                  </ListItemButton>
                </Box>
              );
            })}
          </List>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">Đóng</Button>
      </DialogActions>
    </Dialog>
  );
}
