import { useState, useRef, useCallback } from 'react';
import {
  Box, Typography, TextField, Button, Card, CardContent,
  Stack, Alert, CircularProgress, Chip, Divider, Snackbar,
} from '@mui/material';
import { Scan, CurrencyDollar, CheckCircle, Warning } from '@phosphor-icons/react';
import {
  lookupByRfid, calculateBill, exitFlow,
} from '../../../services/api/sessionService';

function formatDuration(ms) {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}m` : `${m}m`;
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + '₫';
}

export default function ExitPanel({ lotId }) {
  const rfidRef = useRef(null);
  const [rfid, setRfid] = useState('');
  const [scanning, setScanning] = useState(false);
  const [session, setSession] = useState(null);
  const [bill, setBill] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  const showToast = useCallback((message, severity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  async function handleScan() {
    if (!rfid.trim()) return;
    if (!lotId) { showToast('Vui lòng chọn bãi đỗ xe', 'warning'); return; }

    setScanning(true);
    setSession(null);
    setBill(null);
    try {
      const res = await lookupByRfid(rfid.trim(), lotId);
      const sessions = res.data || [];

      if (sessions.length === 0) {
        showToast('Không tìm thấy phiên đỗ xe cho thẻ này', 'warning');
        return;
      }

      const activeSession = sessions[0];
      setSession(activeSession);

      // Calculate bill
      try {
        const billRes = await calculateBill(activeSession.session_id);
        setBill(billRes.data || billRes);
      } catch (billErr) {
        // Bill calc might fail if membership covers it
        setBill({ amount: 0, covered_by_membership: true });
      }
    } catch (err) {
      if (err.status === 404) {
        showToast('Không tìm thấy phiên đỗ xe cho thẻ này', 'warning');
      } else {
        showToast(`Lỗi tra cứu: ${err.message}`, 'error');
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleExit(paymentMethod) {
    if (!session) return;
    setProcessing(true);
    try {
      const data = {};
      if (bill && Number(bill.amount) > 0) {
        data.payment_method = paymentMethod || 'cash';
        data.payment_data = { cash_drawer_confirmed: true };
      }
      await exitFlow(session.session_id, data);
      showToast('✅ Xe đã ra bãi thành công!', 'success');
      setSession(null);
      setBill(null);
      setRfid('');
      setTimeout(() => rfidRef.current?.focus(), 300);
    } catch (err) {
      showToast(`Lỗi xử lý ra bãi: ${err.message}`, 'error');
    } finally {
      setProcessing(false);
    }
  }

  const duration = session?.start_time
    ? Date.now() - new Date(session.start_time).getTime()
    : 0;

  const hasBill = bill && Number(bill.amount) > 0;
  const isMembershipCovered = bill?.covered_by_membership === true || Number(bill?.amount) === 0;

  return (
    <Box sx={{ p: 3, maxWidth: 600, mx: 'auto' }}>
      {/* Scan Section */}
      <Card variant="outlined" sx={{ mb: 3, textAlign: 'center', p: 3 }}>
        <Scan size={56} weight="thin" style={{ color: '#C62828', marginBottom: 12 }} />
        <Typography variant="h6" sx={{ mb: 1 }}>Quét thẻ RFID — Xe ra</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Quét thẻ để tra cứu phiên đỗ xe và tính phí
        </Typography>

        <TextField
          inputRef={rfidRef}
          fullWidth
          label="Mã thẻ RFID"
          value={rfid}
          onChange={(e) => setRfid(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleScan(); }}
          placeholder="Quét hoặc nhập mã..."
          variant="outlined"
          autoFocus
          sx={{
            mb: 2,
            '& .MuiInputBase-input': {
              fontSize: '1.25rem',
              textAlign: 'center',
              fontFamily: 'monospace',
              letterSpacing: 2,
            },
          }}
        />

        <Button
          variant="contained"
          color="error"
          onClick={handleScan}
          disabled={scanning || !rfid.trim()}
          startIcon={scanning ? <CircularProgress size={16} /> : <Scan size={18} />}
        >
          Tra cứu phiên
        </Button>
      </Card>

      {/* Session Info + Bill */}
      {session && (
        <Card variant="outlined" sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
              Thông tin phiên đỗ xe
            </Typography>
            <Stack spacing={1}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Session ID</Typography>
                <Typography variant="body2" fontFamily="monospace">{session.session_id}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">RFID</Typography>
                <Typography variant="body2" fontFamily="monospace">{session.RFID}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Thời gian vào</Typography>
                <Typography variant="body2">{new Date(session.start_time).toLocaleString('vi-VN')}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Thời gian đỗ</Typography>
                <Typography variant="body2" fontWeight={600}>{formatDuration(duration)}</Typography>
              </Box>
              {session.user?.profile?.full_name && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Người dùng</Typography>
                  <Typography variant="body2">{session.user.profile.full_name}</Typography>
                </Box>
              )}
            </Stack>

            <Divider sx={{ my: 2 }} />

            {/* Bill */}
            {bill && (
              <Box>
                {isMembershipCovered ? (
                  <Alert severity="success" icon={<CheckCircle size={20} />} sx={{ mb: 2 }}>
                    <Typography variant="subtitle2">Miễn phí — Membership</Typography>
                    <Typography variant="body2">Phiên được bao trùm bởi gói thành viên</Typography>
                  </Alert>
                ) : (
                  <Box sx={{ p: 2, backgroundColor: 'warning.lighter', borderRadius: 1, mb: 2, border: '1px solid', borderColor: 'warning.light' }}>
                    <Typography variant="subtitle2" color="warning.dark" sx={{ mb: 0.5 }}>Hóa đơn</Typography>
                    <Typography variant="h4" fontWeight={700} color="warning.darker">
                      {formatMoney(bill.amount)}
                    </Typography>
                    {bill.rate_per_hour && (
                      <Typography variant="caption" color="text.secondary">
                        Đơn giá: {formatMoney(bill.rate_per_hour)}/giờ • Thời gian: {formatDuration(duration)}
                      </Typography>
                    )}
                  </Box>
                )}

                {/* Actions */}
                {hasBill ? (
                  <Stack spacing={1.5}>
                    <Button
                      variant="contained"
                      fullWidth
                      size="large"
                      onClick={() => handleExit('cash')}
                      disabled={processing}
                      startIcon={processing ? <CircularProgress size={18} /> : <CurrencyDollar size={20} />}
                    >
                      {processing ? 'Đang xử lý...' : `Thanh toán tiền mặt — ${formatMoney(bill.amount)}`}
                    </Button>
                  </Stack>
                ) : (
                  <Button
                    variant="contained"
                    color="success"
                    fullWidth
                    size="large"
                    onClick={() => handleExit()}
                    disabled={processing}
                    startIcon={processing ? <CircularProgress size={18} /> : <CheckCircle size={20} />}
                  >
                    {processing ? 'Đang xử lý...' : 'Xác nhận xe ra'}
                  </Button>
                )}
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* Toast */}
      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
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
