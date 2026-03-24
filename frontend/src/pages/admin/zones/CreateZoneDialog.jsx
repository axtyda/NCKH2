import { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Stack,
  Alert,
} from '@mui/material';

const DEFAULTS = {
  zoneName: '',
  floor: 1,
  totalSpace: 0,
  rows: 10,
  columns: 20,
};

export default function CreateZoneDialog({ open, onClose, onSubmit, loading }) {
  const [form, setForm] = useState({ ...DEFAULTS });
  const [error, setError] = useState('');

  function handleChange(field) {
    return (e) => {
      setError('');
      const val = e.target.value;
      setForm((prev) => ({ ...prev, [field]: val }));
    };
  }

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const zoneName = form.zoneName.trim();
    if (!zoneName) {
      setError('Tên khu vực không được để trống');
      return;
    }
    const floor = parseInt(form.floor, 10);
    if (!Number.isFinite(floor)) {
      setError('Tầng phải là số nguyên');
      return;
    }
    const totalSpace = parseInt(form.totalSpace, 10);
    if (!Number.isFinite(totalSpace) || totalSpace < 0) {
      setError('Sức chứa phải là số nguyên >= 0');
      return;
    }
    const rows = parseInt(form.rows, 10);
    const columns = parseInt(form.columns, 10);
    if (!Number.isFinite(rows) || rows < 1 || !Number.isFinite(columns) || columns < 1) {
      setError('Kích thước lưới phải >= 1');
      return;
    }
    if (rows > 100 || columns > 100) {
      setError('Kích thước lưới tối đa 100×100');
      return;
    }

    onSubmit({
      zoneName,
      floor,
      totalSpace,
      mapLayout: {
        row: rows,
        column: columns,
        layoutData: [],
        slots: [],
      },
    });
  }

  function handleClose() {
    setForm({ ...DEFAULTS });
    setError('');
    onClose();
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 600 }}>Thêm khu vực mới</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Tên khu vực"
              value={form.zoneName}
              onChange={handleChange('zoneName')}
              autoFocus
              required
              size="small"
            />
            <TextField
              label="Tầng"
              type="number"
              value={form.floor}
              onChange={handleChange('floor')}
              size="small"
            />
            <TextField
              label="Sức chứa"
              type="number"
              value={form.totalSpace}
              onChange={handleChange('totalSpace')}
              inputProps={{ min: 0 }}
              size="small"
            />
            <Stack direction="row" spacing={2}>
              <TextField
                label="Số hàng"
                type="number"
                value={form.rows}
                onChange={handleChange('rows')}
                inputProps={{ min: 1, max: 100 }}
                size="small"
                fullWidth
              />
              <TextField
                label="Số cột"
                type="number"
                value={form.columns}
                onChange={handleChange('columns')}
                inputProps={{ min: 1, max: 100 }}
                size="small"
                fullWidth
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleClose} color="inherit">
            Hủy
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? 'Đang tạo…' : 'Tạo khu vực'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
