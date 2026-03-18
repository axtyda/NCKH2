import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Box, Typography, Stack, Chip, Divider,
  CircularProgress, Alert,
} from '@mui/material';
import {
  Car, Clock, CreditCard, User, MapPin,
  Receipt, CalendarBlank, SignOut, SignIn, Info,
} from '@phosphor-icons/react';
import { getSessionById, estimateBill } from '../../../services/api/sessionService';

function formatDuration(ms) {
  if (!ms || ms < 0) return '—';
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}m` : `${m} phút`;
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + '₫';
}

function InfoRow({ icon: Icon, label, value, mono, color }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ py: 0.5 }}>
      <Icon size={18} weight="duotone" style={{ color: color || '#637381', marginTop: 2, flexShrink: 0 }} />
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
          {label}
        </Typography>
        <Typography variant="body2" fontWeight={600} sx={mono ? { fontFamily: 'monospace' } : {}}>
          {value || '—'}
        </Typography>
      </Box>
    </Stack>
  );
}

export default function SessionDetailDialog({ open, sessionId, onClose }) {
  const [session, setSession] = useState(null);
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && sessionId) {
      fetchDetail();
    }
    return () => { setSession(null); setEstimate(null); setError(''); };
  }, [open, sessionId]);

  async function fetchDetail() {
    setLoading(true);
    setError('');
    try {
      const res = await getSessionById(sessionId);
      const s = res.data || res;
      setSession(s);
      // Fetch estimate for ongoing sessions
      if (s.status === 'ongoing') {
        try {
          const est = await estimateBill(sessionId);
          setEstimate(est.data || est);
        } catch { /* ignore estimate error */ }
      }
    } catch (err) {
      setError(`Không thể tải thông tin phiên: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  const isOngoing = session?.status === 'ongoing';
  const duration = session
    ? (session.end_time
        ? new Date(session.end_time).getTime() - new Date(session.start_time).getTime()
        : Date.now() - new Date(session.start_time).getTime())
    : 0;

  const userName = session?.user?.profile?.full_name
    || session?.user?.user_name
    || session?.user_id
    || '—';

  const plate = session?.license_plate
    || session?.anpr?.plate
    || '—';

  const bill = session?.bill || {};
  const membershipCovered = session?.membership_covered_at_entry;

  const statusMap = {
    ongoing: { label: 'Đang đỗ', color: 'success' },
    complete: { label: 'Hoàn tất', color: 'default' },
    cancelled: { label: 'Đã hủy', color: 'error' },
  };
  const statusInfo = statusMap[session?.status] || { label: session?.status || '—', color: 'default' };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Car size={24} weight="fill" style={{ color: '#1976d2' }} />
        Chi tiết phiên đỗ xe
      </DialogTitle>
      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {session && !loading && (
          <Stack spacing={2}>
            {/* Status & ID */}
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
                #{session.session_id?.slice(0, 16)}...
              </Typography>
              <Chip
                label={statusInfo.label}
                color={statusInfo.color}
                size="small"
                variant={isOngoing ? 'filled' : 'outlined'}
              />
            </Stack>

            <Divider />

            {/* User & Vehicle */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Thông tin xe & người dùng
              </Typography>
              <Box sx={{ pl: 1 }}>
                <InfoRow icon={User} label="Người dùng" value={userName} />
                <InfoRow icon={CreditCard} label="Mã RFID" value={session.RFID} mono />
                <InfoRow icon={Car} label="Biển số xe" value={plate} mono />
                <InfoRow
                  icon={Info}
                  label="Loại phiên"
                  value={membershipCovered ? '🟢 Thành viên (miễn phí)' : '🟡 Khách / Tính phí'}
                />
              </Box>
            </Box>

            <Divider />

            {/* Time */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Thời gian
              </Typography>
              <Box sx={{ pl: 1 }}>
                <InfoRow
                  icon={SignIn}
                  label="Thời gian vào"
                  value={session.start_time ? new Date(session.start_time).toLocaleString('vi-VN') : '—'}
                  color="#22C55E"
                />
                <InfoRow
                  icon={SignOut}
                  label="Thời gian ra"
                  value={session.end_time ? new Date(session.end_time).toLocaleString('vi-VN') : (isOngoing ? 'Chưa ra' : '—')}
                  color={session.end_time ? '#EF4444' : '#919EAB'}
                />
                <InfoRow
                  icon={Clock}
                  label="Tổng thời gian đỗ"
                  value={formatDuration(duration) + (isOngoing ? ' (đang tính)' : '')}
                />
                <InfoRow icon={MapPin} label="Bãi đỗ" value={session.lot?.lotName || session.lot_id || '—'} />
                <InfoRow icon={MapPin} label="Cổng" value={session.gate_id || '—'} />
              </Box>
            </Box>

            <Divider />

            {/* Billing */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Thanh toán
              </Typography>
              <Box sx={{ pl: 1 }}>
                {isOngoing && estimate ? (
                  <>
                    <InfoRow
                      icon={Receipt}
                      label="Phí ước tính hiện tại"
                      value={membershipCovered ? 'Miễn phí (Thành viên)' : formatMoney(estimate.amount)}
                      color="#B76E00"
                    />
                  </>
                ) : (
                  <>
                    <InfoRow
                      icon={Receipt}
                      label="Tổng phí"
                      value={
                        membershipCovered
                          ? 'Miễn phí (Thành viên)'
                          : formatMoney(bill.amount || bill.total_amount || 0)
                      }
                      color={membershipCovered ? '#22C55E' : '#B76E00'}
                    />
                    <InfoRow
                      icon={CreditCard}
                      label="Trạng thái thanh toán"
                      value={bill.status === 'paid' ? '✅ Đã thanh toán' : (bill.status === 'unpaid' ? '⏳ Chưa thanh toán' : (bill.status || '—'))}
                    />
                    {bill.receipt?.method && (
                      <InfoRow icon={CreditCard} label="Phương thức" value={bill.receipt.method} />
                    )}
                  </>
                )}
              </Box>
            </Box>

            {/* Events Timeline */}
            {session.events && session.events.length > 0 && (
              <>
                <Divider />
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                    Lịch sử sự kiện
                  </Typography>
                  <Stack spacing={1} sx={{ pl: 1 }}>
                    {session.events.map((evt, idx) => (
                      <Stack key={idx} direction="row" spacing={1.5} alignItems="center">
                        <Box sx={{
                          width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                          backgroundColor: evt.type === 'entry' ? 'success.main'
                            : evt.type === 'exit' ? 'error.main'
                            : 'info.main',
                        }} />
                        <Typography variant="caption" color="text.secondary" sx={{ minWidth: 130 }}>
                          {new Date(evt.timestamp).toLocaleString('vi-VN')}
                        </Typography>
                        <Typography variant="body2" fontWeight={500}>
                          {evt.type === 'entry' ? 'Xe vào bãi'
                            : evt.type === 'exit' ? 'Xe ra bãi'
                            : evt.type === 'payment' ? 'Thanh toán'
                            : evt.type === 'force_end' ? 'Kết thúc thủ công'
                            : evt.type}
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                </Box>
              </>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="outlined" color="inherit">
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
