import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, Chip, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  Skeleton, Stack, CircularProgress,
} from '@mui/material';
import { ClipboardText, ArrowsClockwise, Eye, Info, ArrowRight } from '@phosphor-icons/react';
import { getAllSystemLogs } from '../../../services/api/systemLogService';

/* ── helpers ── */

/** Format ISO date to DD/MM/YYYY HH:mm:ss */
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Map action.type to Chip color */
function typeChipProps(type) {
  switch (type) {
    case 'create': return { label: 'Tạo mới', color: 'success' };
    case 'update': return { label: 'Cập nhật', color: 'warning' };
    case 'delete': return { label: 'Xóa', color: 'error' };
    default:       return { label: type || '—', color: 'default' };
  }
}

/** Map action.target to friendly Vietnamese label */
function targetLabel(target) {
  const map = {
    user: 'Người dùng',
    lot: 'Bãi đỗ',
    zone: 'Khu vực',
    slot: 'Chỗ đỗ',
    device: 'Thiết bị',
    admin: 'Admin',
    membership: 'Thành viên',
    config: 'Cấu hình',
    session: 'Phiên đỗ',
    card: 'Thẻ RFID',
    guest_card: 'Thẻ khách',
  };
  return map[target] || target || '—';
}

const AUTO_REFRESH_MS = 15_000;

/* ── Advanced Business Log Renderers ── */

function fieldLabel(key) {
  const map = {
    zoneName: 'Tên khu vực',
    floor: 'Tầng',
    totalSpace: 'Sức chứa',
    gates: 'Số lượng cổng ra vào',
    lotName: 'Tên bãi đỗ',
    address: 'Địa chỉ',
    capacity: 'Sức chứa',
    status: 'Trạng thái',
    ongoing_count: 'Đang đỗ',
    device_id: 'Mã thiết bị',
    name: 'Tên thiết bị',
    role: 'Vai trò',
    slotNumber: 'Mã chỗ đỗ',
    slot_type: 'Loại chỗ đỗ',
    isOccupied: 'Trạng thái có xe đỗ',
    position: 'Vị trí',
    span: 'Kích thước hiển thị',
    user_name: 'Tên đăng nhập',
    profile: 'Hồ sơ',
    guest_type: 'Loại khách',
    rfid: 'Mã RFID',
    license_plate: 'Biển số xe',
    checkin_time: 'Giờ vào',
    checkout_time: 'Giờ ra',
    fee: 'Phí đỗ xe',
    'mapLayout.row': 'Số hàng của lưới',
    'mapLayout.column': 'Số cột của lưới',
    'mapLayout.slots': 'Danh sách chỗ đỗ',
    'mapLayout.layoutData': 'Dữ liệu sơ đồ tương tác',
    'profile.full_name': 'Họ và tên',
    'profile.phone': 'Số điện thoại',
  };
  return map[key] || map[key.split('.').pop()] || key;
}

function formatValue(key, val) {
  if (val == null) return 'Trống (null)';
  if (Array.isArray(val)) {
    if (val.length === 0) return 'Trống ([] )';
    return `[ Danh sách ${val.length} mục ]`;
  }
  if (typeof val === 'object') {
    if (val.row !== undefined && val.column !== undefined && Object.keys(val).length === 2) {
       return `Hàng ${val.row}, Cột ${val.column}`;
    }
    if (val.type !== undefined) return val.type;
    return JSON.stringify(val);
  }
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  return String(val);
}

// ── Generic List Extractor ──
function getInfoList(obj, prefix = '') {
  let info = [];
  const ignored = ['_id', '__v', 'created_at', 'updated_at', 'lastUpdated', 'zoneID', 'lot_id', 'zone_id', 'slotID'];
  Object.keys(obj || {}).forEach(key => {
    if (ignored.includes(key) && !prefix) return;
    if (key === '_id') return;
    const val = obj[key];
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
        info = info.concat(getInfoList(val, fullKey));
    } else {
        info.push({ key: fullKey, val: formatValue(fullKey, val) });
    }
  });
  return info;
}

// ── Generic Diff Extractor ──
function getChanges(oldObj, newObj, prefix = '') {
  let changes = [];
  const keys = new Set([...Object.keys(oldObj || {}), ...Object.keys(newObj || {})]);
  const ignored = ['_id', '__v', 'created_at', 'updated_at', 'lastUpdated', 'zoneID', 'lot_id', 'zone_id', 'slotID'];
  keys.forEach(key => {
    if (ignored.includes(key) && !prefix) return;
    if (key === '_id') return;
    const oldVal = oldObj?.[key];
    const newVal = newObj?.[key];
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) return;

    const isOldObj = typeof oldVal === 'object' && oldVal !== null && !Array.isArray(oldVal);
    const isNewObj = typeof newVal === 'object' && newVal !== null && !Array.isArray(newVal);
    if (isOldObj || isNewObj) {
      changes = changes.concat(getChanges(oldVal || {}, newVal || {}, fullKey));
    } else {
      changes.push({ key: fullKey, old: formatValue(fullKey, oldVal), new: formatValue(fullKey, newVal) });
    }
  });
  return changes;
}

// ── Custom Intelligence Engines ──

function ZoneUpdateDiff({ oldZone, newZone }) {
  const changes = [];
  
  // Basic properties
  ['zoneName', 'floor', 'totalSpace'].forEach(key => {
    if (oldZone?.[key] !== newZone?.[key]) {
       changes.push(`Đổi ${fieldLabel(key)} từ "${oldZone?.[key] || 'Trống'}" thành "${newZone?.[key] || 'Trống'}"`);
    }
  });

  // mapLayout slots diffing
  const oldSlots = oldZone?.mapLayout?.slots || [];
  const newSlots = newZone?.mapLayout?.slots || [];
  
  newSlots.forEach(nSlot => {
    const oSlot = oldSlots.find(s => s.slotNumber === nSlot.slotNumber);
    if (!oSlot) {
      changes.push(`Thêm ô đỗ xe số [${nSlot.slotNumber}] tại Hàng ${nSlot.position?.row}, Cột ${nSlot.position?.column}`);
    } else {
      if (oSlot.slot_type !== nSlot.slot_type) {
         changes.push(`Đổi loại ô đỗ [${nSlot.slotNumber}] từ "${oSlot.slot_type}" sang "${nSlot.slot_type}"`);
      }
      if (oSlot.device_id !== nSlot.device_id) {
         if (!nSlot.device_id) changes.push(`Gỡ thiết bị IoT khỏi ô [${nSlot.slotNumber}]`);
         else changes.push(`Gán thiết bị IoT "${nSlot.device_id}" vào ô [${nSlot.slotNumber}]`);
      }
      if (oSlot.position?.row !== nSlot.position?.row || oSlot.position?.column !== nSlot.position?.column) {
         changes.push(`Di dời ô đỗ [${nSlot.slotNumber}] đến vị trí mới (Hàng ${nSlot.position?.row}, Cột ${nSlot.position?.column})`);
      }
      if (oSlot.isOccupied !== nSlot.isOccupied) {
         changes.push(`Đổi trạng thái ô [${nSlot.slotNumber}]: ${nSlot.isOccupied ? 'Có xe đỗ' : 'Trống'}`);
      }
    }
  });
  
  oldSlots.forEach(oSlot => {
    if (!newSlots.find(s => s.slotNumber === oSlot.slotNumber)) {
       changes.push(`Đã xóa ô đỗ [${oSlot.slotNumber}] khỏi bản đồ`);
    }
  });

  // Size changes
  const oldRow = oldZone?.mapLayout?.row;
  const oldCol = oldZone?.mapLayout?.column;
  const newRow = newZone?.mapLayout?.row;
  const newCol = newZone?.mapLayout?.column;
  if (oldRow !== newRow || oldCol !== newCol) {
     changes.push(`Cập nhật kích thước lưới bản đồ từ ${oldRow}x${oldCol} thành ${newRow}x${newCol}`);
  }

  // Gates diffing
  const oldGates = oldZone?.gates || [];
  const newGates = newZone?.gates || [];
  if (oldGates.length !== newGates.length) {
     changes.push(`Thay đổi số lượng cổng ra vào từ ${oldGates.length} thành ${newGates.length} cổng`);
  }

  if (changes.length === 0) return <Typography variant="body2" color="text.secondary">Không có thay đổi dữ liệu nổi bật trong khu vực.</Typography>;

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, backgroundColor: '#FFFDF5' }}>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        {changes.map((txt, i) => (
          <li key={i}><Typography variant="body2" sx={{ mb: 0.5 }}>{txt}</Typography></li>
        ))}
      </ul>
    </Paper>
  );
}

function GenericUpdateDiff({ oldData, newData }) {
    const changes = getChanges(oldData, newData);
    if (changes.length === 0) return <Typography variant="body2" color="text.secondary" fontStyle="italic">Không có dữ liệu thay đổi cụ thể.</Typography>;
    return (
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Table size="small">
          <TableHead sx={{ backgroundColor: 'grey.50' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 600, width: '30%' }}>Trường thông tin</TableCell>
              <TableCell sx={{ fontWeight: 600, width: '35%' }}>Giá trị cũ</TableCell>
              <TableCell sx={{ fontWeight: 600, width: '35%' }}>Giá trị mới</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {changes.map((item, idx) => (
              <TableRow key={idx} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                <TableCell sx={{ fontWeight: 500, color: 'text.secondary', fontSize: '0.85rem' }}>{fieldLabel(item.key)}</TableCell>
                <TableCell sx={{ color: 'error.main', textDecoration: 'line-through', fontSize: '0.85rem' }}>{item.old}</TableCell>
                <TableCell sx={{ color: 'success.main', fontWeight: 600, fontSize: '0.85rem' }}>{item.new}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    );
}

function CreateDeleteDetails({ type, data }) {
  if (!data) return <Typography variant="body2" color="text.secondary">Không có dữ liệu chi tiết.</Typography>;
  const info = getInfoList(data);
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, backgroundColor: type === 'create' ? '#F0FFF4' : '#FFF5F5' }}>
      <Stack spacing={1}>
        {info.map((item, idx) => (
          <Box key={idx} sx={{ display: 'flex' }}>
             <Typography variant="body2" sx={{ width: 140, fontWeight: 600, color: 'text.secondary' }}>
               {fieldLabel(item.key)}:
             </Typography>
             <Typography variant="body2" sx={{ flex: 1, wordBreak: 'break-all' }}>{item.val}</Typography>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

/* ── Detail Dialog ── */

function DetailDialog({ open, onClose, log }) {
  if (!log) return null;
  const { action } = log;
  const data = action.type === 'delete' ? action.oldValue : action.newValue;

  let name = '—';
  let objectId = '—';
  let parentLot = data?.lot_id || data?.lotId || (action.oldValue ? (action.oldValue.lot_id || action.oldValue.lotId) : '—');
  let parentZone = data?.zone_id || data?.zoneID || (action.oldValue ? (action.oldValue.zone_id || action.oldValue.zoneID) : '—');

  if (action.target === 'zone') {
    name = data?.zoneName || '—';
    objectId = data?.zone_id || '—';
  } else if (action.target === 'device') {
    name = data?.name || '—';
    objectId = data?.device_id || '—';
  } else if (action.target === 'card' || action.target === 'guest_card') {
    name = data?.license_plate || '—';
    objectId = data?.rfid || '—';
  } else if (action.target === 'user') {
    name = data?.profile?.full_name || data?.user_name || '—';
    objectId = data?._id || '—';
  } else if (data) {
    objectId = data?._id || '—';
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700 }}>
        <Info size={22} weight="duotone" />
        Báo cáo chi tiết sự kiện hệ thống
      </DialogTitle>
      
      <DialogContent dividers>
        <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 700, color: 'primary.main', textTransform: 'uppercase' }}>
          I. Khái quát thông tin
        </Typography>
        <Paper variant="outlined" sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
          <Table size="small">
            <TableBody>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, width: 220, bgcolor: 'grey.50' }}>Thao tác thực hiện</TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Chip size="small" {...typeChipProps(action?.type)} />
                    <Chip size="small" label={targetLabel(action?.target)} variant="outlined" />
                  </Stack>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Tên thành phần bị tác động</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{name}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Mã định danh (ID/RFID)</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>{objectId}</TableCell>
              </TableRow>
              {parentLot !== '—' && (
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Thuộc bãi đỗ xe (Lot ID)</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{parentLot}</TableCell>
                </TableRow>
              )}
              {parentZone !== '—' && (
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Thuộc khu vực (Zone ID)</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{parentZone}</TableCell>
                </TableRow>
              )}
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Thời gian ghi nhận</TableCell>
                <TableCell>{fmtDate(log.createdAt)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Người thực hiện / Hệ thống</TableCell>
                <TableCell>{log.admin_id === 'unknown' ? 'Khách / Hệ thống (Chưa định danh)' : log.admin_id}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>Địa chỉ mạng (IP)</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {log.ip || '—'}
                  <Tooltip title="Dùng để truy vết bảo mật, xác định nguồn gốc thao tác." arrow placement="right">
                    <IconButton size="small" sx={{ ml: 1, p: 0 }}><Info size={16} color="gray" /></IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Paper>

        <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 700, color: 'primary.main', textTransform: 'uppercase' }}>
          II. Dữ liệu chuyên sâu của thao tác
        </Typography>
        
        {action?.type === 'update' ? (
          action.target === 'zone' ? (
            <ZoneUpdateDiff oldZone={action.oldValue} newZone={action.newValue} />
          ) : (
            <GenericUpdateDiff oldData={action.oldValue} newData={action.newValue} />
          )
        ) : (
          <CreateDeleteDetails type={action?.type} data={data} />
        )}

      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="outlined" size="small">Đóng báo cáo</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Main page ── */

export default function AuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);        // 0-indexed for MUI
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const timerRef = useRef(null);

  const fetchLogs = useCallback(async (showFullLoader = false) => {
    if (showFullLoader) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await getAllSystemLogs({ page: page + 1, limit: rowsPerPage }); // API is 1-indexed
      setLogs(res.data || []);
      setTotal(res.pagination?.total_items ?? 0);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, rowsPerPage]);

  // Initial load + on page/size change
  useEffect(() => {
    fetchLogs(true);
  }, [fetchLogs]);

  // Auto-refresh
  useEffect(() => {
    timerRef.current = setInterval(() => fetchLogs(false), AUTO_REFRESH_MS);
    return () => clearInterval(timerRef.current);
  }, [fetchLogs]);

  const handleManualRefresh = () => fetchLogs(false);

  const handlePageChange = (_e, newPage) => setPage(newPage);

  const handleRowsPerPageChange = (e) => {
    setRowsPerPage(parseInt(e.target.value, 10));
    setPage(0);
  };

  /* ── Render ── */
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{
        px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300',
        backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2,
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <ClipboardText size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Nhật ký hệ thống
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />

        {/* Auto-refresh indicator */}
        <Tooltip title="Tự động làm mới mỗi 15 giây">
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'grey.500', fontSize: '0.75rem' }}>
            {refreshing && <CircularProgress size={14} color="inherit" />}
            <Typography variant="caption" color="text.secondary">Auto-refresh</Typography>
          </Stack>
        </Tooltip>

        {/* Manual refresh */}
        <Tooltip title="Làm mới ngay">
          <IconButton onClick={handleManualRefresh} disabled={refreshing} size="small">
            <ArrowsClockwise size={20} weight={refreshing ? 'regular' : 'bold'} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Table */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 0 }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, width: 170 }}>Thời gian</TableCell>
                <TableCell sx={{ fontWeight: 700, width: 160 }}>Admin</TableCell>
                <TableCell sx={{ fontWeight: 700, width: 130 }}>IP</TableCell>
                <TableCell sx={{ fontWeight: 700, width: 110 }}>Hành động</TableCell>
                <TableCell sx={{ fontWeight: 700, width: 130 }}>Đối tượng</TableCell>
                <TableCell sx={{ fontWeight: 700, width: 64, textAlign: 'center' }}>Chi tiết</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading ? (
                // Skeleton rows
                Array.from({ length: rowsPerPage > 10 ? 10 : rowsPerPage }).map((_, i) => (
                  <TableRow key={`skel-${i}`}>
                    {Array.from({ length: 6 }).map((_, j) => (
                      <TableCell key={j}><Skeleton variant="text" /></TableCell>
                    ))}
                  </TableRow>
                ))
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 8 }}>
                    <Stack alignItems="center" spacing={1} sx={{ color: 'grey.400' }}>
                      <ClipboardText size={48} weight="thin" />
                      <Typography variant="body2" color="text.secondary">Chưa có nhật ký nào</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => {
                  const chipProps = typeChipProps(log.action?.type);
                  return (
                    <TableRow
                      key={log._id}
                      hover
                      sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
                    >
                      <TableCell sx={{ fontFamily: 'var(--font-secondary)', fontSize: '0.82rem' }}>
                        {fmtDate(log.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Tooltip title={log.admin_id === 'unknown' ? 'Hành động từ khách hoặc hệ thống tự kích hoạt' : log.admin_id || ''} arrow>
                          <Typography variant="body2" noWrap sx={{ maxWidth: 140 }}>
                            {log.admin_id === 'unknown' ? 'Khách / Hệ thống' : (log.admin_id || '—')}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontFamily="monospace" fontSize="0.82rem">
                          {log.ip || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" {...chipProps} />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={targetLabel(log.action?.target)} variant="outlined" />
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip title="Xem chi tiết">
                          <IconButton size="small" onClick={() => setSelectedLog(log)}>
                            <Eye size={18} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      {/* Pagination */}
      <TablePagination
        component="div"
        count={total}
        page={page}
        onPageChange={handlePageChange}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={handleRowsPerPageChange}
        rowsPerPageOptions={[10, 25, 50, 100]}
        labelRowsPerPage="Số dòng:"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count !== -1 ? count : `hơn ${to}`}`}
        sx={{ borderTop: '1px solid', borderColor: 'grey.300', backgroundColor: '#fff' }}
      />

      {/* Detail dialog */}
      <DetailDialog
        open={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        log={selectedLog}
      />
    </Box>
  );
}
