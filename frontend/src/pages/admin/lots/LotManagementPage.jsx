import { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  CircularProgress,
  Snackbar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  Tooltip,
  TablePagination,
} from '@mui/material';
import {
  Warehouse,
  Plus,
  PencilSimple,
  Trash,
  MapTrifold,
  Car,
  ArrowsCounterClockwise,
} from '@phosphor-icons/react';
import { getAllLots, createLot, updateLot, deleteLot } from '../../../services/api/lotService';

// ─── Create / Edit Dialog ────────────────────────────────────────────────────

function LotFormDialog({ open, onClose, onSubmit, lot, loading }) {
  const isEdit = Boolean(lot);
  const [lotName, setLotName] = useState('');
  const [address, setAddress] = useState('');
  const [capacity, setCapacity] = useState('');

  useEffect(() => {
    if (open) {
      setLotName(lot?.lotName || '');
      setAddress(lot?.address || '');
      setCapacity(lot?.capacity != null ? String(lot.capacity) : '');
    }
  }, [open, lot]);

  const handleSubmit = () => {
    const data = {
      lotName: lotName.trim(),
      address: address.trim(),
      capacity: Number(capacity),
    };
    if (!data.lotName || !data.address || !data.capacity || data.capacity <= 0) return;
    onSubmit(data);
  };

  const valid =
    lotName.trim() &&
    address.trim() &&
    capacity &&
    Number(capacity) > 0;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{isEdit ? 'Cập nhật bãi xe' : 'Thêm bãi xe mới'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <TextField
            label="Tên bãi xe"
            value={lotName}
            onChange={(e) => setLotName(e.target.value)}
            fullWidth
            required
            autoFocus
          />
          <TextField
            label="Địa chỉ"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            fullWidth
            required
          />
          <TextField
            label="Sức chứa tối đa"
            type="number"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            fullWidth
            required
            inputProps={{ min: 1 }}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={loading}>Hủy</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={loading || !valid}
          startIcon={loading ? <CircularProgress size={16} /> : null}
        >
          {isEdit ? 'Lưu thay đổi' : 'Tạo bãi xe'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Delete Confirm Dialog ───────────────────────────────────────────────────

function DeleteConfirmDialog({ open, onClose, onConfirm, lotName, loading }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Xác nhận lưu trữ bãi xe</DialogTitle>
      <DialogContent>
        <Typography>
          Bạn có chắc chắn muốn lưu trữ (archive) bãi xe <strong>{lotName}</strong>? Bãi xe sẽ không
          nhận phiên đỗ xe mới nhưng dữ liệu lịch sử vẫn được giữ lại.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={loading}>Hủy</Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} /> : <Trash size={16} />}
        >
          Lưu trữ
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function LotManagementPage() {
  const [lots, setLots] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  // Pagination
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);

  // Create / Edit dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editLot, setEditLot] = useState(null);
  const [formLoading, setFormLoading] = useState(false);

  // Delete dialog
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingLot, setDeletingLot] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const showToast = useCallback((message, severity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  const fetchLots = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await getAllLots({
        page: page + 1,
        limit: rowsPerPage,
        status: 'all',
      });
      setLots(res.data || []);
      setTotalItems(res.pagination?.total_items || 0);
    } catch (err) {
      showToast(`Lỗi tải danh sách bãi xe: ${err.message}`, 'error');
    } finally {
      setLoadingList(false);
    }
  }, [page, rowsPerPage, showToast]);

  useEffect(() => {
    fetchLots();
  }, [fetchLots]);

  // Helpers
  const getZoneCount = (lot) => Array.isArray(lot.zones) ? lot.zones.length : 0;

  // ── Actions ──

  const handleCreate = () => {
    setEditLot(null);
    setFormOpen(true);
  };

  const handleEdit = (lot) => {
    setEditLot(lot);
    setFormOpen(true);
  };

  const handleFormSubmit = async (data) => {
    setFormLoading(true);
    try {
      if (editLot) {
        await updateLot(editLot.lot_id, data);
        showToast('Cập nhật bãi xe thành công');
      } else {
        await createLot(data);
        showToast('Tạo bãi xe thành công');
      }
      setFormOpen(false);
      setEditLot(null);
      fetchLots();
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'error');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteClick = (lot) => {
    setDeletingLot(lot);
    setDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingLot) return;
    setDeleteLoading(true);
    try {
      await deleteLot(deletingLot.lot_id);
      showToast('Đã lưu trữ bãi xe thành công');
      setDeleteOpen(false);
      setDeletingLot(null);
      fetchLots();
    } catch (err) {
      showToast(`Lỗi: ${err.message}`, 'error');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <Box
        sx={{
          px: 3,
          py: 2,
          borderBottom: '1px solid',
          borderColor: 'grey.300',
          backgroundColor: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <Warehouse size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý bãi giữ xe
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Làm mới">
          <IconButton onClick={fetchLots} disabled={loadingList}>
            <ArrowsCounterClockwise size={20} />
          </IconButton>
        </Tooltip>
        <Button
          variant="contained"
          startIcon={<Plus size={18} />}
          onClick={handleCreate}
        >
          Thêm bãi xe
        </Button>
      </Box>

      {/* Table */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
        <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow sx={{ backgroundColor: 'grey.50' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Mã bãi xe</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Tên bãi xe</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Địa chỉ</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">
                    <Tooltip title="Số lượng khu vực"><span>Zones</span></Tooltip>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">
                    <Tooltip title="Số xe đang đậu"><span>Đang đậu</span></Tooltip>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">
                    <Tooltip title="Sức chứa tối đa"><span>Sức chứa</span></Tooltip>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Trạng thái</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 6 }}>
                      <CircularProgress size={32} />
                    </TableCell>
                  </TableRow>
                ) : lots.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      Chưa có bãi xe nào. Bấm "Thêm bãi xe" để tạo mới.
                    </TableCell>
                  </TableRow>
                ) : (
                  lots.map((lot) => (
                    <TableRow key={lot.lot_id} hover>
                      <TableCell>
                        <Typography variant="body2" fontFamily="monospace" fontWeight={600}>
                          {lot.lot_id}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{lot.lotName}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">{lot.address}</Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          icon={<MapTrifold size={14} />}
                          label={getZoneCount(lot)}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          icon={<Car size={14} />}
                          label={lot.ongoing_count || 0}
                          size="small"
                          color={lot.ongoing_count > 0 ? 'warning' : 'default'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Typography variant="body2" fontWeight={600}>{lot.capacity}</Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={lot.status === 'active' ? 'Hoạt động' : 'Lưu trữ'}
                          color={lot.status === 'active' ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="Chỉnh sửa">
                            <IconButton
                              size="small"
                              onClick={() => handleEdit(lot)}
                              disabled={lot.status === 'archived'}
                            >
                              <PencilSimple size={18} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Lưu trữ">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteClick(lot)}
                              disabled={lot.status === 'archived'}
                            >
                              <Trash size={18} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={totalItems}
            page={page}
            onPageChange={(_, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25]}
            labelRowsPerPage="Số hàng mỗi trang:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>
      </Box>

      {/* Dialogs */}
      <LotFormDialog
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditLot(null); }}
        onSubmit={handleFormSubmit}
        lot={editLot}
        loading={formLoading}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onClose={() => { setDeleteOpen(false); setDeletingLot(null); }}
        onConfirm={handleDeleteConfirm}
        lotName={deletingLot?.lotName || ''}
        loading={deleteLoading}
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
