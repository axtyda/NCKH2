import { useState, useEffect, useCallback, useMemo } from 'react';
import { Box, Typography, Button, TextField, Stack, Snackbar, Alert, Paper } from '@mui/material';
import { FloppyDisk, X } from '@phosphor-icons/react';
import EditorToolbar from './EditorToolbar';
import LayoutGrid from './LayoutGrid';
import { updateZone, updateZoneLayout, updateSlot } from '../../../services/api/zoneService';
import { getAllDevices, updateDevice } from '../../../services/api/deviceService';
import useDeviceStatus from '../../../hooks/useDeviceStatus';
import {
  buildDeviceAssignmentUpdate,
  buildDeviceUnassignUpdate,
  serializeLayoutForBackend,
} from './zoneEditorUtils';

export default function ZoneEditorPanel({ lotId, zone, onUpdateEnd }) {
  const [activeTool, setActiveTool] = useState('select');
  const [slotOrientation, setSlotOrientation] = useState('horizontal');
  
  // Local state for edits
  const [zoneName, setZoneName] = useState(zone?.zoneName || '');
  const [totalSpace, setTotalSpace] = useState(zone?.totalSpace || 0);
  const [layoutData, setLayoutData] = useState([]);
  const [slots, setSlots] = useState([]);

  // IoT device state
  const [zoneDevices, setZoneDevices] = useState([]);
  const { isDeviceOnline } = useDeviceStatus();

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  /**
   * Backend stores layoutData items as { row, column, type, span, direction? }  
   * Frontend needs { type, position: { row, column }, span, direction? }  
   * Also, arrows are stored as type='road' with a direction field — convert back to type='arrow'
   */
  function deserializeLayoutData(backendItems) {
    if (!Array.isArray(backendItems)) return [];
    return backendItems.map(item => {
      const hasDirection = !!item.direction;
      let span = item.span || { rows: 1, cols: 1 };
      if (item.type === 'entry' || item.type === 'exit') {
        span = { rows: 2, cols: 2 };
      }
      return {
        type: hasDirection ? 'arrow' : item.type,
        position: item.position || { row: item.row, column: item.column },
        span,
        ...(item.direction ? { direction: item.direction } : {}),
      };
    });
  }

  function getSlotIdentity(slotData) {
    return slotData?.slot_id || slotData?.slotNumber || '';
  }

  function filterDevicesForZone(devices) {
    return (devices || []).filter((device) => {
      const deviceLotId = device?.target?.lot_id;
      const deviceZoneId = device?.target?.zone_id;

      if (!deviceLotId || deviceLotId !== lotId) return false;
      if (!deviceZoneId) return true;
      return deviceZoneId === zone?.zone_id;
    });
  }

  // Fetch devices for this lot and keep only lot-scoped or current-zone devices.
  const fetchDevices = useCallback(async () => {
    if (!lotId || !zone?.zone_id) return;
    try {
      const res = await getAllDevices({ lot_id: lotId, limit: 100 });
      setZoneDevices(filterDevicesForZone(res.data || []));
    } catch (err) {
      console.error('Failed to fetch devices for zone:', err);
      setZoneDevices([]);
    }
  }, [lotId, zone?.zone_id]);

  // Reset local state when zone changes 
  useEffect(() => {
    if (zone) {
      setZoneName(zone.zoneName || '');
      setTotalSpace(zone.totalSpace || 0);
      setLayoutData(deserializeLayoutData(zone.mapLayout?.layoutData));
      setSlots(Array.isArray(zone.mapLayout?.slots) ? [...zone.mapLayout.slots] : []);
      fetchDevices();
      return;
    }
    setZoneDevices([]);
  }, [zone, fetchDevices]);

  // Compute if there are any active edits
  const isDirty = useMemo(() => {
    if (!zone) return false;
    
    if (zoneName !== (zone.zoneName || '')) return true;
    if (Number(totalSpace) !== (zone.totalSpace || 0)) return true;

    const initialSlots = Array.isArray(zone.mapLayout?.slots) ? zone.mapLayout.slots : [];
    if (JSON.stringify(slots) !== JSON.stringify(initialSlots)) return true;

    const initialLayout = deserializeLayoutData(zone.mapLayout?.layoutData);
    if (JSON.stringify(layoutData) !== JSON.stringify(initialLayout)) return true;

    return false;
  }, [zone, zoneName, totalSpace, slots, layoutData]);

  const persistedSlotKeys = useMemo(() => {
    const keys = new Set(
      (zone?.mapLayout?.slots || [])
        .map((slot) => getSlotIdentity(slot))
        .filter(Boolean)
    );

    (slots || []).forEach((slot) => {
      if (!slot?.slot_id) return;
      const slotKey = getSlotIdentity(slot);
      if (slotKey) keys.add(slotKey);
    });

    return keys;
  }, [zone, slots]);

  const canToggleSlotOccupancy = useCallback(
    (slotData) => {
      const slotKey = getSlotIdentity(slotData);
      return Boolean(slotKey && persistedSlotKeys.has(slotKey));
    },
    [persistedSlotKeys]
  );

  const canAssignDevice = useCallback(
    (cellType, itemData) => {
      if (cellType !== 'slot') return true;
      return canToggleSlotOccupancy(itemData);
    },
    [canToggleSlotOccupancy]
  );

  if (!zone) {
    return (
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bg: 'grey.100' }}>
        <Typography color="text.secondary">Chọn một khu vực từ danh sách bên trái để chỉnh sửa</Typography>
      </Box>
    );
  }

  const handleRotateSlot = () => {
    setSlotOrientation((prev) => (prev === 'horizontal' ? 'vertical' : 'horizontal'));
  };

  // Device assign handler: update device in backend with grid_position
  const handleDeviceAssign = async (cellType, deviceId, position, itemData) => {
    if (!canAssignDevice(cellType, itemData)) {
      setToast({
        open: true,
        message: 'Vui long luu bo cuc truoc khi gan thiet bi',
        severity: 'warning',
      });
      return;
    }

    try {
      await updateDevice(
        deviceId,
        buildDeviceAssignmentUpdate({
          lotId,
          zoneId: zone.zone_id,
          cellType,
          position,
          itemData,
        })
      );
      setToast({ open: true, message: 'Đã gán thiết bị thành công', severity: 'success' });
      fetchDevices(); // refresh device list
    } catch (err) {
      setToast({ open: true, message: `Lỗi gán thiết bị: ${err.message}`, severity: 'error' });
    }
  };

  // Device unassign handler: remove grid_position from device
  const handleDeviceUnassign = async (cellType, deviceId) => {
    try {
      await updateDevice(
        deviceId,
        buildDeviceUnassignUpdate({
          lotId,
          zoneId: zone.zone_id,
        })
      );
      setToast({ open: true, message: 'Đã gỡ thiết bị', severity: 'success' });
      fetchDevices();
    } catch (err) {
      setToast({ open: true, message: `Lỗi gỡ thiết bị: ${err.message}`, severity: 'error' });
    }
  };

  const handleToggleSlotOccupancy = async (slotData) => {
    const slotId = getSlotIdentity(slotData);
    if (!slotId) return;
    if (!canToggleSlotOccupancy(slotData)) {
      setToast({
        open: true,
        message: 'Vui long luu bo cuc truoc khi cap nhat trang thai o do',
        severity: 'warning',
      });
      return;
    }

    const nextOccupied = !slotData.isOccupied;
    const nextStatus = nextOccupied ? 'unavailable' : 'available';

    try {
      await updateSlot(lotId, zone.zone_id, slotId, {
        isOccupied: nextOccupied,
        status: nextStatus,
      });
      setSlots((prevSlots) =>
        prevSlots.map((slot) => {
          const currentId = slot.slot_id || slot.slotNumber;
          if (currentId !== slotId) return slot;
          return {
            ...slot,
            isOccupied: nextOccupied,
            status: nextStatus,
          };
        })
      );
      setToast({
        open: true,
        message: nextOccupied ? 'Đã cập nhật trạng thái: có xe' : 'Đã cập nhật trạng thái: trống',
        severity: 'success',
      });
    } catch (err) {
      setToast({ open: true, message: `Lỗi cập nhật trạng thái ô đỗ: ${err.message}`, severity: 'error' });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // 1. Update basic info
      if (zoneName !== zone.zoneName || totalSpace !== zone.totalSpace) {
        await updateZone(lotId, zone.zone_id, {
          zoneName,
          totalSpace: Number(totalSpace),
        });
      }

      const serializedLayout = serializeLayoutForBackend(layoutData, slots);

      const layoutResponse = await updateZoneLayout(lotId, zone.zone_id, {
        row: zone.mapLayout?.row || 10,
        column: zone.mapLayout?.column || 20,
        layoutData: serializedLayout,
        slots,
      });

      const savedZone = layoutResponse?.data;
      if (Array.isArray(savedZone?.mapLayout?.slots)) {
        setSlots(savedZone.mapLayout.slots);
      }
      if (Array.isArray(savedZone?.mapLayout?.layoutData)) {
        setLayoutData(deserializeLayoutData(savedZone.mapLayout.layoutData));
      }

      setToast({ open: true, message: 'Đã lưu thay đổi thành công', severity: 'success' });
      onUpdateEnd?.(zone.zone_id); // trigger refresh and preserve selection
    } catch (err) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setZoneName(zone.zoneName || '');
    setTotalSpace(zone.totalSpace || 0);
    setLayoutData(deserializeLayoutData(zone.mapLayout?.layoutData));
    setSlots(Array.isArray(zone.mapLayout?.slots) ? [...zone.mapLayout.slots] : []);
    setActiveTool('select');
  };

  const gridRows = zone.mapLayout?.row || 10;
  const gridCols = zone.mapLayout?.column || 20;

  return (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', backgroundColor: 'grey.100' }}>
      
      {/* Header Info & Actions */}
      <Paper elevation={0} sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 0, borderBottom: '1px solid', borderColor: 'grey.200' }}>
        <Box>
          <Typography variant="h6" fontWeight={600} fontFamily="var(--font-primary)">
            Chỉnh sửa: {zone.zoneName}
          </Typography>
          <Typography variant="body2" color="text.secondary" fontFamily="var(--font-secondary)">
            ID: {zone.zone_id} • Lưới {gridCols}×{gridRows}
          </Typography>
        </Box>
        {isDirty && (
          <Stack direction="row" spacing={2}>
            <Button variant="outlined" color="inherit" onClick={handleDiscard} startIcon={<X />} disabled={saving}>
              Hủy thay đổi
            </Button>
            <Button variant="contained" color="primary" onClick={handleSave} startIcon={<FloppyDisk />} disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu bố cục'}
            </Button>
          </Stack>
        )}
      </Paper>

      {/* Basic Settings */}
      <Paper elevation={0} sx={{ p: 2, borderRadius: 0, borderBottom: '1px solid', borderColor: 'grey.200' }}>
        <Stack direction="row" spacing={3} alignItems="center">
          <TextField
            label="Tên khu vực"
            size="small"
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value)}
            sx={{ width: 200 }}
          />
          <TextField
            label="Sức chứa (tổng)"
            size="small"
            type="number"
            value={totalSpace}
            onChange={(e) => setTotalSpace(e.target.value)}
            sx={{ width: 140 }}
          />
        </Stack>
      </Paper>

      {/* Editor Main Area */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <EditorToolbar
          activeTool={activeTool}
          onToolChange={setActiveTool}
          slotOrientation={slotOrientation}
          onRotateSlot={handleRotateSlot}
        />
        <LayoutGrid
          rows={gridRows}
          columns={gridCols}
          layoutData={layoutData}
          slots={slots}
          activeTool={activeTool}
          slotOrientation={slotOrientation}
          onLayoutChange={setLayoutData}
          onSlotsChange={setSlots}
          // IoT device props
          devices={zoneDevices}
          isDeviceOnline={isDeviceOnline}
          onDeviceAssign={handleDeviceAssign}
          onDeviceUnassign={handleDeviceUnassign}
          onToggleSlotOccupancy={handleToggleSlotOccupancy}
          canToggleSlotOccupancy={canToggleSlotOccupancy}
          canAssignDevice={canAssignDevice}
        />
      </Box>

      {/* Notification */}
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
