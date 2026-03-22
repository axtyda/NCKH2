import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, Paper, Chip, CircularProgress,
  TextField, InputAdornment, Button, Stack, Snackbar, Alert,
  IconButton, Tooltip,
} from '@mui/material';
import { MagnifyingGlass, Warning, ArrowClockwise, Eye } from '@phosphor-icons/react';
import ForceEndDialog from './ForceEndDialog';
import ExpiredMembershipDialog from './ExpiredMembershipDialog';
import SessionDetailDialog from './SessionDetailDialog';
import { getAllSessions } from '../../../services/api/sessionService';

function formatDuration(ms) {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}m` : `${m} phút`;
}

export default function ActiveSessionsPanel({ lotId, onSessionChange }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [forceEndSession, setForceEndSession] = useState(null);
  const [expiredSession, setExpiredSession] = useState(null);
  const [detailSessionId, setDetailSessionId] = useState(null);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  const showToast = useCallback((message, severity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  const fetchSessions = useCallback(async () => {
    if (!lotId) {
      setSessions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = { status: 'ongoing', limit: 100, sort_by: 'start_time', sort_order: 'desc', lot_id: lotId };
      const res = await getAllSessions(params);
      setSessions(res.data || []);
    } catch (err) {
      console.error('Failed to load sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [lotId]);

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 30000); // Poll every 30s
    const handleSessionCreated = () => {
      fetchSessions();
      if (onSessionChange) onSessionChange();
    };
    window.addEventListener('session-created', handleSessionCreated);
    return () => {
      clearInterval(interval);
      window.removeEventListener('session-created', handleSessionCreated);
    };
  }, [fetchSessions, onSessionChange]);

  function isMembershipExpired(session) {
    if (!session.user?.membership_plan) return false;
    const endDate = session.user.membership_plan.end_date;
    if (!endDate) return false;
    return new Date(endDate) < new Date();
  }

  const filtered = sessions.filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (s.session_id || '').toLowerCase().includes(q) ||
      (s.RFID || '').toLowerCase().includes(q) ||
      (s.user?.profile?.full_name || '').toLowerCase().includes(q) ||
      (s.user?.user_id || '').toLowerCase().includes(q)
    );
  });

  return (
    <Box sx={{ p: 3 }}>
      {/* Toolbar */}
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
        <TextField
          size="small"
          placeholder="Tìm theo tên, RFID, session ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: <InputAdornment position="start"><MagnifyingGlass size={16} /></InputAdornment>,
          }}
          sx={{ minWidth: 280 }}
        />
        <Button
          size="small"
          startIcon={<ArrowClockwise size={16} />}
          onClick={fetchSessions}
          color="inherit"
        >
          Làm mới
        </Button>
        <Box sx={{ flex: 1 }} />
        <Chip label={`${sessions.length} phiên hoạt động`} color="primary" size="small" />
      </Stack>

      {/* Table */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}><CircularProgress /></Box>
      ) : filtered.length === 0 ? (
        <Box sx={{ textAlign: 'center', pt: 6 }}>
          <Typography color="text.secondary">Không có phiên đỗ xe nào đang hoạt động</Typography>
        </Box>
      ) : (
        <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'grey.200' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'grey.50' }}>
                <TableCell sx={{ fontWeight: 600 }}>Session</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Người dùng</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>RFID</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Vào lúc</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Thời gian đỗ</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Trạng thái</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Hành động</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((session) => {
                const duration = Date.now() - new Date(session.start_time).getTime();
                const expired = isMembershipExpired(session);
                const userName = session.user?.profile?.full_name || session.user_id || '—';
                const expiryTime = session.user?.membership_plan?.end_date;

                return (
                  <TableRow key={session.session_id} hover>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                      {session.session_id?.slice(0, 12)}...
                    </TableCell>
                    <TableCell>{userName}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace' }}>{session.RFID || '—'}</TableCell>
                    <TableCell>{new Date(session.start_time).toLocaleString('vi-VN')}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{formatDuration(duration)}</TableCell>
                    <TableCell>
                      {expired ? (
                        <Chip
                          icon={<Warning size={14} />}
                          label={`⚠ Hết hạn lúc ${new Date(expiryTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}
                          color="warning"
                          size="small"
                          variant="outlined"
                          sx={{ cursor: 'pointer' }}
                          onClick={() => setExpiredSession(session)}
                        />
                      ) : (
                        <Chip label="Đang đỗ" color="success" size="small" variant="outlined" />
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                        <Tooltip title="Xem chi tiết">
                          <IconButton
                            size="small"
                            onClick={() => setDetailSessionId(session.session_id)}
                            color="primary"
                          >
                            <Eye size={18} />
                          </IconButton>
                        </Tooltip>
                        <Button
                          size="small"
                          color="error"
                          variant="text"
                          onClick={() => setForceEndSession(session)}
                          sx={{ textTransform: 'none', fontSize: '0.8rem' }}
                        >
                          Kết thúc
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Force End Dialog */}
      <ForceEndDialog
        open={!!forceEndSession}
        session={forceEndSession}
        onClose={() => setForceEndSession(null)}
        onSuccess={() => {
          setForceEndSession(null);
          showToast('Đã kết thúc phiên thành công');
          fetchSessions();
          if (onSessionChange) onSessionChange();
        }}
      />

      {/* Expired Membership Dialog */}
      <ExpiredMembershipDialog
        open={!!expiredSession}
        session={expiredSession}
        onClose={() => setExpiredSession(null)}
        onSuccess={() => {
          setExpiredSession(null);
          showToast('Đã áp dụng thời gian tính phí');
          fetchSessions();
        }}
      />

      {/* Session Detail Dialog */}
      <SessionDetailDialog
        open={!!detailSessionId}
        sessionId={detailSessionId}
        onClose={() => setDetailSessionId(null)}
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
