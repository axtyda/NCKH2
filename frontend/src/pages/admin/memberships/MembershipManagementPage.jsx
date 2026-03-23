import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Dialog,
  TextField,
  Grid,
  Snackbar,
  Alert,
  Chip,
  CircularProgress,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import { CreditCard, Plus, WarningCircle } from '@phosphor-icons/react';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import membershipService from '../../../services/membershipService';

// Helper: đọc giá từ cả số thuần tuý lẫn dạng Decimal128 object của MongoDB
const parseDecimal = (val) => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Number(val);
  // Decimal128 từ mongoose/mongodb có dạng { $numberDecimal: '150000' }
  if (val.$numberDecimal !== undefined) return Number(val.$numberDecimal);
  return Number(String(val)) || 0;
};

export default function MembershipManagementPage() {
  const [memberships, setMemberships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState('create');
  const [current, setCurrent] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [confirmDelete, setConfirmDelete] = useState({ open: false, id: null, name: '' });

  useEffect(() => { fetchMemberships(); }, []);

  const fetchMemberships = async () => {
    setLoading(true);
    try {
      const res = await membershipService.getMemberships();
      const list = Array.isArray(res) ? res : (res.data || []);
      setMemberships(list);
    } catch (err) {
      showSnackbar(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const showSnackbar = (message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  };

  const handleCreate = () => {
    setDialogMode('create');
    setCurrent({ name: '', stat: { duration: 1, price: '' } });
    setDialogOpen(true);
  };

  const handleEdit = (row) => {
    setDialogMode('edit');
    setCurrent({
      ...row,
      stat: {
        duration: row.stat?.duration || 1,
        price: parseDecimal(row.stat?.price),
      }
    });
    setDialogOpen(true);
  };

  const handleSave = async (formData) => {
    try {
      const payload = {
        name: formData.name,
        stat: {
          duration: Number(formData.stat.duration),
          price: Number(formData.stat.price),
        }
      };
      if (dialogMode === 'create') {
        await membershipService.createMembership(payload);
        showSnackbar('Tạo gói thành viên thành công');
      } else {
        await membershipService.updateMembership(current.membership_id, payload);
        showSnackbar('Cập nhật gói thành viên thành công');
      }
      setDialogOpen(false);
      fetchMemberships();
    } catch (err) {
      showSnackbar(err.message, 'error');
    }
  };

  const handleDeletePrompt = (row) => {
    setConfirmDelete({ open: true, id: row.membership_id, name: row.name });
  };

  const handleConfirmDelete = async () => {
    try {
      await membershipService.deleteMembership(confirmDelete.id);
      showSnackbar('Xóa gói thành viên thành công');
      fetchMemberships();
    } catch (err) {
      showSnackbar(err.message, 'error');
    } finally {
      setConfirmDelete({ open: false, id: null, name: '' });
    }
  };

  const getRowId = (row) => row.membership_id || row._id;

  const columns = [
    {
      field: 'name', headerName: 'Tên gói', flex: 1, minWidth: 200,
    },
    {
      field: 'duration', headerName: 'Thời hạn', width: 130,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <Chip label={`${params.row.stat?.duration || 0} tháng`} size="small" color="primary" variant="outlined" />
        </Box>
      )
    },
    {
      field: 'price', headerName: 'Giá (VNĐ)', width: 180,
      renderCell: (params) => {
        const p = params.row.stat?.price;
        const num = parseDecimal(p);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
            <Typography variant="body2" fontWeight={600} color="success.main">
              {num.toLocaleString('vi-VN')} ₫
            </Typography>
          </Box>
        );
      }
    },
    {
      field: 'actions', headerName: 'Hành động', width: 130,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <IconButton size="small" onClick={() => handleEdit(params.row)} title="Chỉnh sửa">
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={() => handleDeletePrompt(params.row)} title="Xóa" color="error">
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      )
    }
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <CreditCard size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700}>
            Quản lý Gói Thành viên
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="contained"
          startIcon={<Plus size={18} weight="bold" />}
          onClick={handleCreate}
          sx={{ textTransform: 'none' }}
        >
          Thêm gói mới
        </Button>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3, backgroundColor: '#FAFBFC' }}>
        <Card sx={{ border: '1px solid', borderColor: 'grey.200', boxShadow: 'none' }}>
          <CardContent>
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                <CircularProgress />
              </Box>
            ) : (
              <Box sx={{ height: 500, width: '100%' }}>
                <DataGrid
                  rows={memberships}
                  columns={columns}
                  getRowId={getRowId}
                  pageSize={10}
                  disableSelectionOnClick
                />
              </Box>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <MembershipForm
          data={current}
          isEdit={dialogMode === 'edit'}
          onSave={handleSave}
          onCancel={() => setDialogOpen(false)}
        />
      </Dialog>

      {/* Confirm Delete Dialog */}
      <Dialog
        open={confirmDelete.open}
        onClose={() => setConfirmDelete({ ...confirmDelete, open: false })}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2, p: 1 } }}
      >
        <Box sx={{ p: 3, textAlign: 'center' }}>
          <WarningCircle size={72} weight="fill" style={{ color: '#f44336', margin: '0 auto 16px' }} />
          <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>Xóa Gói Thành viên</Typography>
          <Typography sx={{ color: 'text.secondary', mb: 4 }}>
            Bạn có chắc chắn muốn xóa gói <strong>"{confirmDelete.name}"</strong> không? Hành động này không thể hoàn tác.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2 }}>
            <Button onClick={() => setConfirmDelete({ ...confirmDelete, open: false })} variant="outlined" color="inherit" sx={{ width: 130 }}>Hủy</Button>
            <Button onClick={handleConfirmDelete} variant="contained" color="error" sx={{ width: 130 }}>Xóa</Button>
          </Box>
        </Box>
      </Dialog>

      {/* Snackbar */}
      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={() => setSnackbar({ ...snackbar, open: false })}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

// Form Component
function MembershipForm({ data, isEdit, onSave, onCancel }) {
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (!data) { setFormData({}); return; }
    setFormData({ ...data, stat: { ...(data.stat || {}) } });
  }, [data]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ p: 3 }}>
      <Typography variant="h6" sx={{ mb: 3 }}>
        {isEdit ? 'Cập nhật Gói Thành viên' : 'Thêm Gói Thành viên Mới'}
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12}>
          <TextField
            label="Tên gói"
            value={formData.name || ''}
            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
            fullWidth
            required
            size="small"
            placeholder="Ví dụ: Gói Học sinh, Gói Tháng..."
          />
        </Grid>
        <Grid item xs={6}>
          <TextField
            label="Thời hạn (tháng)"
            type="number"
            inputProps={{ min: 1, max: 24 }}
            value={formData.stat?.duration || ''}
            onChange={(e) => setFormData(prev => ({ ...prev, stat: { ...prev.stat, duration: e.target.value } }))}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={6}>
          <TextField
            label="Giá (VNĐ)"
            type="number"
            inputProps={{ min: 0 }}
            value={formData.stat?.price || ''}
            onChange={(e) => setFormData(prev => ({ ...prev, stat: { ...prev.stat, price: e.target.value } }))}
            fullWidth
            required
            size="small"
            placeholder="Ví dụ: 150000"
          />
        </Grid>
      </Grid>
      <CardActions sx={{ mt: 3, justifyContent: 'flex-end', px: 0 }}>
        <Button onClick={onCancel} variant="outlined" color="inherit">Hủy bỏ</Button>
        <Button type="submit" variant="contained" color="primary">
          {isEdit ? 'Lưu thay đổi' : 'Thêm mới'}
        </Button>
      </CardActions>
    </Box>
  );
}
