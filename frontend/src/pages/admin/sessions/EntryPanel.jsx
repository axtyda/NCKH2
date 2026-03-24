import { useState, useRef, useCallback } from 'react';
import {
  Box, Typography, TextField, Button, Card, CardContent,
  Stack, Alert, CircularProgress, Chip, Divider, Snackbar,
} from '@mui/material';
import { Scan, CarSimple, UserCircle, Warning } from '@phosphor-icons/react';
import { lookupByRfid, unifiedEntry, guestEntry } from '../../../services/api/sessionService';

export default function EntryPanel({ lotId }) {
  const rfidRef = useRef(null);
  const [rfid, setRfid] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lookupResult, setLookupResult] = useState(null); // { sessions, user, cardType, membershipExpired }
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  const showToast = useCallback((message, severity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  async function handleScan() {
    if (!rfid.trim()) return;
    if (!lotId) { showToast('Vui lòng chọn bãi đỗ xe', 'warning'); return; }

    setScanning(true);
    setLookupResult(null);
    try {
      const res = await lookupByRfid(rfid.trim(), lotId);
      const sessions = res.data || [];

      if (sessions.length > 0) {
        // Card already has active session
        setLookupResult({
          type: 'already_active',
          sessions,
        });
      } else {
        // No active session - card is ready for entry
        setLookupResult({
          type: 'ready',
          rfid: rfid.trim(),
        });
      }
    } catch (err) {
      if (err.status === 404) {
        setLookupResult({
          type: 'ready',
          rfid: rfid.trim(),
        });
      } else {
        showToast(`Lỗi tra cứu: ${err.message}`, 'error');
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleEntry() {
    if (!lotId) { showToast('Vui lòng chọn bãi đỗ xe', 'warning'); return; }
    setProcessing(true);
    try {
      const res = await unifiedEntry({
        RFID: rfid.trim(),
        lot_id: lotId,
      });
      const session = res.data || {};
      showToast(`✅ Xe đã vào bãi — Phiên: ${session.session_id || 'OK'}`, 'success');
      setRfid('');
      setLookupResult(null);
      setTimeout(() => rfidRef.current?.focus(), 300);
    } catch (err) {
      showToast(`Lỗi tạo phiên: ${err.message}`, 'error');
    } finally {
      setProcessing(false);
    }
  }

  async function handleGuestEntry() {
    if (!lotId) { showToast('Vui lòng chọn bãi đỗ xe', 'warning'); return; }
    setProcessing(true);
    try {
      const res = await guestEntry({
        lot_id: lotId,
      });
      const session = res.data || {};
      showToast(
        `✅ Phát thẻ khách — RFID: ${session.RFID || 'N/A'} — Phiên: ${session.session_id || 'OK'}`,
        'success'
      );
      setRfid('');
      setLookupResult(null);
      setTimeout(() => rfidRef.current?.focus(), 300);
    } catch (err) {
      showToast(`Lỗi phát thẻ khách: ${err.message}`, 'error');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <Box sx={{ p: 3, maxWidth: 600, mx: 'auto' }}>
      {/* Scan Section */}
      <Card variant="outlined" sx={{ mb: 3, textAlign: 'center', p: 3 }}>
        <Scan size={56} weight="thin" style={{ color: '#00a76f', marginBottom: 12 }} />
        <Typography variant="h6" sx={{ mb: 1 }}>Quét thẻ RFID — Xe vào</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Quét thẻ bằng đầu đọc hoặc nhập mã thủ công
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

        <Stack direction="row" spacing={2} justifyContent="center">
          <Button
            variant="contained"
            onClick={handleScan}
            disabled={scanning || !rfid.trim()}
            startIcon={scanning ? <CircularProgress size={16} /> : <Scan size={18} />}
          >
            Quét thẻ
          </Button>
          <Button
            variant="outlined"
            onClick={handleGuestEntry}
            disabled={processing}
            startIcon={<CarSimple size={18} />}
          >
            Phát thẻ khách
          </Button>
        </Stack>
      </Card>

      {/* Result Card */}
      {lookupResult && lookupResult.type === 'already_active' && (
        <Alert severity="warning" icon={<Warning size={24} />} sx={{ mb: 2 }}>
          <Typography variant="subtitle2" fontWeight={600}>Thẻ này đang có phiên đỗ xe hoạt động</Typography>
          <Typography variant="body2">
            Phiên: {lookupResult.sessions[0]?.session_id} — Vào lúc:{' '}
            {new Date(lookupResult.sessions[0]?.start_time).toLocaleString('vi-VN')}
          </Typography>
        </Alert>
      )}

      {lookupResult && lookupResult.type === 'ready' && (
        <Card variant="outlined" sx={{ backgroundColor: 'success.lighter', borderColor: 'success.main' }}>
          <CardContent>
            <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
              <UserCircle size={40} weight="fill" style={{ color: '#22C55E' }} />
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>Thẻ sẵn sàng cho xe vào</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                  RFID: {lookupResult.rfid}
                </Typography>
              </Box>
            </Stack>
            <Divider sx={{ my: 1.5 }} />
            <Button
              variant="contained"
              color="success"
              fullWidth
              size="large"
              onClick={handleEntry}
              disabled={processing}
              startIcon={processing ? <CircularProgress size={18} /> : <CarSimple size={20} />}
            >
              {processing ? 'Đang xử lý...' : 'Cho xe vào bãi'}
            </Button>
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
