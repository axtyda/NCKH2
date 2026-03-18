import { useState, useEffect, useCallback } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Box, Typography, Stack, Alert, CircularProgress,
  FormControl, InputLabel, Select, MenuItem, Checkbox,
  FormControlLabel, Divider,
} from '@mui/material';
import { Warning } from '@phosphor-icons/react';
import { exitOverride, estimateBill } from '../../../services/api/sessionService';

function formatDuration(ms) {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}m` : `${m}m`;
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + '₫';
}

const REASONS = [
  { value: 'owner_request', label: 'Chủ xe yêu cầu' },
  { value: 'lost_card', label: 'Mất thẻ' },
  { value: 'violation', label: 'Vi phạm' },
  { value: 'other', label: 'Khác' },
];

export default function ForceEndDialog({ open, session, onClose, onSuccess }) {
  const [reason, setReason] = useState('owner_request');
  const [confirmedPayment, setConfirmedPayment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [estimate, setEstimate] = useState(null);

  useEffect(() => {
    if (open && session) {
      setReason('owner_request');
      setConfirmedPayment(false);
      setError('');
      fetchEstimate();
    }
  }, [open, session]);

  async function fetchEstimate() {
    if (!session) return;
    try {
      const res = await estimateBill(session.session_id);
      setEstimate(res.data || res);
    } catch {
      setEstimate(null);
    }
  }

  async function handleSubmit() {
    setError('');
    if (estimate && Number(estimate.amount) > 0 && !confirmedPayment) {
      setError('Vui lòng xác nhận đã thu phí trước khi kết thúc');
      return;
    }

    setLoading(true);
    try {
      await exitOverride(session.session_id, {
        reason,
        admin_id: 'admin',
      });
      onSuccess();
    } catch (err) {
      setError(`Lỗi: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!session) return null;

  const duration = Date.now() - new Date(session.start_time).getTime();
  const hasFee = estimate && Number(estimate.amount) > 0;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Warning size={24} weight="fill" style={{ color: '#FF5630' }} />
        Kết thúc phiên đỗ xe
      </DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Session info */}
        <Box sx={{ p: 2, backgroundColor: 'grey.50', borderRadius: 1, mb: 2 }}>
          <Stack spacing={0.5}>
            <Typography variant="body2">
              <strong>Session:</strong> {session.session_id?.slice(0, 12)}...
            </Typography>
            <Typography variant="body2">
              <strong>Vào lúc:</strong> {new Date(session.start_time).toLocaleString('vi-VN')}
            </Typography>
            <Typography variant="body2">
              <strong>Thời gian đỗ:</strong> {formatDuration(duration)}
            </Typography>
            <Typography variant="body2">
              <strong>RFID:</strong> {session.RFID || '—'}
            </Typography>
            {estimate && (
              <Typography variant="body2">
                <strong>Phí ước tính:</strong>{' '}
                <span style={{ color: hasFee ? '#B76E00' : '#22C55E', fontWeight: 700 }}>
                  {hasFee ? formatMoney(estimate.amount) : 'Miễn phí'}
                </span>
              </Typography>
            )}
          </Stack>
        </Box>

        {/* Reason */}
        <FormControl fullWidth size="small" sx={{ mb: 2 }}>
          <InputLabel>Lý do kết thúc</InputLabel>
          <Select value={reason} label="Lý do kết thúc" onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>
            ))}
          </Select>
        </FormControl>

        {/* Payment confirmation for guest sessions */}
        {hasFee && (
          <FormControlLabel
            control={
              <Checkbox
                checked={confirmedPayment}
                onChange={(e) => setConfirmedPayment(e.target.checked)}
              />
            }
            label={`Đã thu phí ${formatMoney(estimate.amount)}`}
            sx={{ ml: 0 }}
          />
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit">Hủy</Button>
        <Button
          variant="contained"
          color="error"
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? <CircularProgress size={20} /> : 'Xác nhận kết thúc'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
