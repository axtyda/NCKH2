import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Stack,
  Chip,
  Divider,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  Car,
  Clock,
  CreditCard,
  User,
  MapPin,
  Receipt,
  SignOut,
  SignIn,
  Info,
  ImageSquare,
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
    return () => {
      setSession(null);
      setEstimate(null);
      setError('');
    };
  }, [open, sessionId]);

  async function fetchDetail() {
    setLoading(true);
    setError('');
    try {
      const res = await getSessionById(sessionId);
      const detail = res.data || res;
      setSession(detail);

      if (detail.status === 'ongoing') {
        try {
          const est = await estimateBill(sessionId);
          setEstimate(est.data || est);
        } catch {
          setEstimate(null);
        }
      }
    } catch (err) {
      setError(`Không thể tải thông tin phiên: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  const isOngoing = session?.status === 'ongoing';
  const startTime = session?.start_time || session?.startTime;
  const endTime = session?.end_time || session?.endTime;
  const duration = session
    ? (endTime
        ? new Date(endTime).getTime() - new Date(startTime).getTime()
        : Date.now() - new Date(startTime).getTime())
    : 0;

  const userName =
    session?.user?.profile?.full_name ||
    session?.user?.user_name ||
    session?.user_id ||
    '—';

  const plate = session?.license_plate || session?.anpr?.plate || session?.vehiclePlate || '—';
  const bill = session?.bill || {};
  const membershipCovered = session?.membership_covered_at_entry || session?.membershipCovered;
  const entryImages = Array.isArray(session?.media?.entry_images) ? session.media.entry_images : [];
  const plateImage = session?.anpr?.crop_image || session?.media?.entry_image_url || null;

  const statusMap = {
    ongoing: { label: 'Đang đỗ', color: 'success' },
    complete: { label: 'Hoàn tất', color: 'default' },
    cancelled: { label: 'Đã hủy', color: 'error' },
  };
  const statusInfo = statusMap[session?.status] || { label: session?.status || '—', color: 'default' };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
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
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
                #{(session.session_id || session.id || '—').slice(0, 18)}
              </Typography>
              <Chip
                label={statusInfo.label}
                color={statusInfo.color}
                size="small"
                variant={isOngoing ? 'filled' : 'outlined'}
              />
            </Stack>

            <Divider />

            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Xe và người dùng
              </Typography>
              <Box sx={{ pl: 1 }}>
                <InfoRow icon={User} label="Người dùng" value={userName} />
                <InfoRow icon={CreditCard} label="RFID" value={session.RFID} mono />
                <InfoRow icon={Car} label="Biển số xe" value={plate} mono />
                <InfoRow
                  icon={Info}
                  label="Loại phiên"
                  value={membershipCovered ? 'Thành viên / miễn phí' : 'Khách / tính phí'}
                />
              </Box>
            </Box>

            <Divider />

            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Thời gian
              </Typography>
              <Box sx={{ pl: 1 }}>
                <InfoRow
                  icon={SignIn}
                  label="Thời gian vào"
                  value={startTime ? new Date(startTime).toLocaleString('vi-VN') : '—'}
                  color="#22C55E"
                />
                <InfoRow
                  icon={SignOut}
                  label="Thời gian ra"
                  value={endTime ? new Date(endTime).toLocaleString('vi-VN') : (isOngoing ? 'Chưa ra' : '—')}
                  color={endTime ? '#EF4444' : '#919EAB'}
                />
                <InfoRow
                  icon={Clock}
                  label="Tổng thời gian đỗ"
                  value={formatDuration(duration) + (isOngoing ? ' (đang tính)' : '')}
                />
                <InfoRow icon={MapPin} label="Bãi đỗ" value={session?.lot?.lotName || session?.lotName || session?.lot_id || session?.lotId || '—'} />
                <InfoRow icon={MapPin} label="Cổng" value={session?.gate_id || '—'} />
              </Box>
            </Box>

            <Divider />

            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                Thanh toán
              </Typography>
              <Box sx={{ pl: 1 }}>
                {isOngoing && estimate ? (
                  <InfoRow
                    icon={Receipt}
                    label="Phí ước tính hiện tại"
                    value={membershipCovered ? 'Miễn phí (thành viên)' : formatMoney(estimate.amount)}
                    color="#B76E00"
                  />
                ) : (
                  <>
                    <InfoRow
                      icon={Receipt}
                      label="Tổng phí"
                      value={membershipCovered ? 'Miễn phí (thành viên)' : formatMoney(bill.amount || 0)}
                      color={membershipCovered ? '#22C55E' : '#B76E00'}
                    />
                    <InfoRow
                      icon={CreditCard}
                      label="Trạng thái thanh toán"
                      value={
                        bill.status === 'paid'
                          ? 'Đã thanh toán'
                          : bill.status === 'unpaid'
                          ? 'Chưa thanh toán'
                          : (bill.status || '—')
                      }
                    />
                    {bill.receipt?.method && (
                      <InfoRow icon={CreditCard} label="Phương thức" value={bill.receipt.method} />
                    )}
                  </>
                )}
              </Box>
            </Box>

            {(plateImage || entryImages.length > 0) && (
              <>
                <Divider />
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                    Hình ảnh
                  </Typography>
                  <Stack spacing={2}>
                    {plateImage && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                          Ảnh biển số xe
                        </Typography>
                        <Box
                          component="img"
                          src={plateImage}
                          alt="Biển số xe"
                          sx={{
                            width: '100%',
                            maxWidth: 320,
                            height: 140,
                            objectFit: 'contain',
                            borderRadius: 1,
                            border: '1px solid',
                            borderColor: 'grey.300',
                            backgroundColor: 'grey.50',
                          }}
                        />
                      </Box>
                    )}

                    {entryImages.length > 0 && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                          Ảnh chụp entry
                        </Typography>
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
                          {entryImages.map((image, index) => (
                            <Box
                              key={`${session.session_id || session.id || 'session'}-entry-${index}`}
                              component="img"
                              src={image}
                              alt={`Entry ${index + 1}`}
                              sx={{
                                width: '100%',
                                aspectRatio: '4 / 3',
                                objectFit: 'cover',
                                borderRadius: 1,
                                border: '1px solid',
                                borderColor: 'grey.300',
                                backgroundColor: 'grey.50',
                              }}
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                </Box>
              </>
            )}

            {session.events && session.events.length > 0 && (
              <>
                <Divider />
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, color: 'primary.main' }}>
                    Lịch sử sự kiện
                  </Typography>
                  <Stack spacing={1} sx={{ pl: 1 }}>
                    {session.events.map((event, index) => (
                      <Stack key={`${event.type}-${index}`} direction="row" spacing={1.5} alignItems="center">
                        <ImageSquare size={14} weight="fill" style={{ color: '#1976d2' }} />
                        <Typography variant="caption" color="text.secondary" sx={{ minWidth: 140 }}>
                          {new Date(event.timestamp).toLocaleString('vi-VN')}
                        </Typography>
                        <Typography variant="body2" fontWeight={500}>
                          {event.type}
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
