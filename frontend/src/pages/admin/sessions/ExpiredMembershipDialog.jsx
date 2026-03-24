import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Box, Typography, Stack, Alert, CircularProgress,
  TextField, Divider,
} from '@mui/material';
import { Warning, Clock } from '@phosphor-icons/react';

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + '₫';
}

export default function ExpiredMembershipDialog({ open, session, onClose, onSuccess }) {
  const [billingStart, setBillingStart] = useState('');
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const defaultRate = 5000; // VND per hour default

  useEffect(() => {
    if (open && session) {
      const expiryTime = session.user?.membership_plan?.end_date;
      if (expiryTime) {
        const dt = new Date(expiryTime);
        setBillingStart(toLocalDatetimeInput(dt));
      } else {
        setBillingStart(toLocalDatetimeInput(new Date(session.start_time)));
      }
      setError('');
    }
  }, [open, session]);

  // Recalculate estimated cost when billingStart changes
  useEffect(() => {
    if (!billingStart || !session) {
      setEstimatedCost(0);
      return;
    }
    const start = new Date(billingStart);
    const now = new Date();
    const diffMs = Math.max(0, now - start);
    const hours = Math.ceil(diffMs / (60 * 60 * 1000));
    setEstimatedCost(hours * defaultRate);
  }, [billingStart, session]);

  function toLocalDatetimeInput(date) {
    const d = new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function handleApply() {
    setError('');
    if (!billingStart) { setError('Vui lòng chọn thời điểm bắt đầu tính phí'); return; }

    setLoading(true);
    try {
      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
      const token = localStorage.getItem('admin_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}/api/sessions/${session.session_id}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          billing_start_override: new Date(billingStart).toISOString(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || `HTTP ${res.status}`);
      }
      onSuccess();
    } catch (err) {
      setError(`Lỗi: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!session) return null;

  const entryTime = new Date(session.start_time);
  const expiryTime = session.user?.membership_plan?.end_date
    ? new Date(session.user.membership_plan.end_date)
    : null;
  const now = new Date();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Warning size={24} weight="fill" style={{ color: '#FFAB00' }} />
        Membership hết hạn trong phiên đỗ
      </DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Timeline */}
        <Box sx={{ p: 2, backgroundColor: 'grey.50', borderRadius: 1, mb: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>Dòng thời gian</Typography>
          <Stack spacing={1.5}>
            {/* Entry */}
            <Stack direction="row" spacing={2} alignItems="center">
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: 'success.main', flexShrink: 0 }} />
              <Box>
                <Typography variant="body2" fontWeight={600}>Xe vào bãi</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entryTime.toLocaleString('vi-VN')}
                </Typography>
              </Box>
            </Stack>

            {/* Connector */}
            <Box sx={{ ml: '5px', borderLeft: '2px dashed', borderColor: 'grey.300', height: 8 }} />

            {/* Expiry */}
            {expiryTime && (
              <>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: 'warning.main', flexShrink: 0 }} />
                  <Box>
                    <Typography variant="body2" fontWeight={600} color="warning.dark">Membership hết hạn</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {expiryTime.toLocaleString('vi-VN')}
                    </Typography>
                  </Box>
                </Stack>
                <Box sx={{ ml: '5px', borderLeft: '2px dashed', borderColor: 'grey.300', height: 8 }} />
              </>
            )}

            {/* Now */}
            <Stack direction="row" spacing={2} alignItems="center">
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: 'info.main', flexShrink: 0 }} />
              <Box>
                <Typography variant="body2" fontWeight={600}>Hiện tại</Typography>
                <Typography variant="caption" color="text.secondary">
                  {now.toLocaleString('vi-VN')}
                </Typography>
              </Box>
            </Stack>
          </Stack>
        </Box>

        {/* Billing start input */}
        <TextField
          label="Bắt đầu tính tiền từ"
          type="datetime-local"
          value={billingStart}
          onChange={(e) => setBillingStart(e.target.value)}
          fullWidth
          size="small"
          InputLabelProps={{ shrink: true }}
          helperText="Mặc định là thời điểm membership hết hạn. Admin có thể điều chỉnh (vd: thêm thời gian ân hạn)."
          sx={{ mb: 2 }}
        />

        {/* Estimated cost */}
        <Box sx={{ p: 2, backgroundColor: 'warning.lighter', borderRadius: 1, border: '1px solid', borderColor: 'warning.light' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="body2" color="warning.dark">Chi phí ước tính:</Typography>
            <Typography variant="h5" fontWeight={700} color="warning.darker">
              {formatMoney(estimatedCost)}
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Đơn giá: {formatMoney(defaultRate)}/giờ • Cập nhật khi thay đổi thời gian
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">Hủy</Button>
        <Button
          variant="contained"
          color="warning"
          onClick={handleApply}
          disabled={loading}
        >
          {loading ? <CircularProgress size={20} /> : 'Áp dụng'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
