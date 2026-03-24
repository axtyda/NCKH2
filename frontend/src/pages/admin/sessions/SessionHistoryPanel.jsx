import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, Paper, Chip, CircularProgress,
  TextField, InputAdornment, Button, Stack, TablePagination,
  IconButton, Tooltip,
} from '@mui/material';
import { MagnifyingGlass, ArrowClockwise, Eye } from '@phosphor-icons/react';
import SessionDetailDialog from './SessionDetailDialog';
import { getAllSessions } from '../../../services/api/sessionService';

function formatDuration(startTime, endTime) {
  if (!startTime || !endTime) return '—';
  const ms = new Date(endTime).getTime() - new Date(startTime).getTime();
  if (ms < 0) return '—';
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}m` : `${m} phút`;
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + '₫';
}

export default function SessionHistoryPanel({ lotId }) {
  const [sessions, setSessions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [detailSessionId, setDetailSessionId] = useState(null);

  const fetchSessions = useCallback(async () => {
    if (!lotId) {
      setSessions([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = {
        status: 'complete',
        limit: rowsPerPage,
        page: page + 1,
        sort_by: 'updatedAt',
        sort_order: 'desc',
        lot_id: lotId,
      };
      const res = await getAllSessions(params);
      setSessions(res.data || []);
      setTotal(res.pagination?.total_items || res.total || 0);
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setLoading(false);
    }
  }, [lotId, page, rowsPerPage]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Reset page when lot changes
  useEffect(() => {
    setPage(0);
  }, [lotId]);

  const filtered = sessions.filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (s.session_id || '').toLowerCase().includes(q) ||
      (s.RFID || '').toLowerCase().includes(q) ||
      (s.vehiclePlate || s.license_plate || '').toLowerCase().includes(q) ||
      (s.user?.profile?.full_name || '').toLowerCase().includes(q) ||
      (s.user?.user_id || s.user_id || '').toLowerCase().includes(q)
    );
  });

  return (
    <Box sx={{ p: 3 }}>
      {/* Toolbar */}
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
        <TextField
          size="small"
          placeholder="Tìm theo tên, RFID, biển số, session ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: <InputAdornment position="start"><MagnifyingGlass size={16} /></InputAdornment>,
          }}
          sx={{ minWidth: 300 }}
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
        <Chip label={`${total} phiên đã kết thúc`} color="default" size="small" variant="outlined" />
      </Stack>

      {/* Table */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}><CircularProgress /></Box>
      ) : filtered.length === 0 ? (
        <Box sx={{ textAlign: 'center', pt: 6 }}>
          <Typography color="text.secondary">Không có phiên đỗ xe nào trong lịch sử</Typography>
        </Box>
      ) : (
        <>
          <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'grey.200' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'grey.50' }}>
                  <TableCell sx={{ fontWeight: 600 }}>Session</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Người dùng</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>RFID</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Biển số</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Vào lúc</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Ra lúc</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Thời gian đỗ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Phí</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Thanh toán</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 600 }}>Chi tiết</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((session) => {
                  const userName = session.user?.profile?.full_name || session.user_id || '—';
                  const plate = session.vehiclePlate || session.license_plate || session.anpr?.plate || '—';
                  const fee = session.totalAmount ?? session.bill?.amount ?? 0;
                  const membershipCovered = session.membershipCovered || session.membership_covered_at_entry;
                  const billStatus = session.billStatus || session.bill?.status || '—';

                  return (
                    <TableRow key={session.session_id || session.id} hover>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                        {(session.session_id || session.id || '—').slice(0, 12)}...
                      </TableCell>
                      <TableCell>{userName}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{session.RFID || '—'}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{plate}</TableCell>
                      <TableCell sx={{ fontSize: '0.8rem' }}>
                        {session.startTime || session.start_time
                          ? new Date(session.startTime || session.start_time).toLocaleString('vi-VN')
                          : '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.8rem' }}>
                        {session.endTime || session.end_time
                          ? new Date(session.endTime || session.end_time).toLocaleString('vi-VN')
                          : '—'}
                      </TableCell>
                      <TableCell>
                        {formatDuration(
                          session.startTime || session.start_time,
                          session.endTime || session.end_time
                        )}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {membershipCovered ? (
                          <Chip label="Miễn phí" color="success" size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
                        ) : (
                          formatMoney(fee)
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={billStatus === 'paid' ? 'Đã TT' : billStatus === 'unpaid' ? 'Chưa TT' : billStatus}
                          color={billStatus === 'paid' ? 'success' : 'warning'}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: '0.7rem' }}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip title="Xem chi tiết">
                          <IconButton
                            size="small"
                            onClick={() => setDetailSessionId(session.session_id || session.id)}
                          >
                            <Eye size={18} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination
            component="div"
            count={total}
            page={page}
            onPageChange={(_, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25, 50]}
            labelRowsPerPage="Số dòng:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </>
      )}

      {/* Detail Dialog */}
      <SessionDetailDialog
        open={!!detailSessionId}
        sessionId={detailSessionId}
        onClose={() => setDetailSessionId(null)}
      />
    </Box>
  );
}
