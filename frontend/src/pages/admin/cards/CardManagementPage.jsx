import { useState, useEffect } from 'react';
import {
  Box, Typography, Button, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, Paper, Chip, CircularProgress,
  Snackbar, Alert, Tabs, Tab,
} from '@mui/material';
import { IdentificationCard, Plus } from '@phosphor-icons/react';
import RegisterCardDialog from './RegisterCardDialog';
import { listUsers } from '../../../services/api/userService';

export default function CardManagementPage() {
  const [tab, setTab] = useState(0);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => { fetchUsers(); }, []);

  async function fetchUsers() {
    setLoading(true);
    try {
      const data = await listUsers();
      const list = Array.isArray(data) ? data : (data.data || []);
      setUsers(list);
    } catch (err) {
      showToast(`Lỗi tải danh sách: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  function showToast(message, severity = 'success') {
    setToast({ open: true, message, severity });
  }

  // Filter users who have rfid_cards (membership card holders)
  const memberUsers = users.filter(
    (u) => Array.isArray(u.rfid_cards) && u.rfid_cards.length > 0 && u.membership_plan?.status === 'yes'
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <IdentificationCard size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý Thẻ RFID
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="contained"
          startIcon={<Plus size={18} weight="bold" />}
          onClick={() => setIsRegisterOpen(true)}
          sx={{ textTransform: 'none' }}
        >
          Đăng ký thẻ mới
        </Button>
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', backgroundColor: '#fff' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Thẻ thành viên" />
          <Tab label="Thẻ khách" />
        </Tabs>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
        {tab === 0 && (
          loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}><CircularProgress /></Box>
          ) : memberUsers.length === 0 ? (
            <Box sx={{ textAlign: 'center', pt: 6 }}>
              <IdentificationCard size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
              <Typography color="text.secondary">Chưa có thẻ thành viên nào được đăng ký</Typography>
            </Box>
          ) : (
            <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'grey.200' }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: 'grey.50' }}>
                    <TableCell sx={{ fontWeight: 600 }}>Mã thẻ RFID</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Người dùng</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>SĐT</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Gói membership</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Ngày hết hạn</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Trạng thái</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {memberUsers.map((user) => {
                    const plan = user.membership_plan || {};
                    const endDate = plan.end_date ? new Date(plan.end_date) : null;
                    const isExpired = endDate && endDate < new Date();
                    return (user.rfid_cards || []).map((rfid) => (
                      <TableRow key={`${user.user_id}-${rfid}`} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{rfid}</TableCell>
                        <TableCell>{user.profile?.full_name || user.user_name || user.user_id}</TableCell>
                        <TableCell>{user.profile?.phone || '—'}</TableCell>
                        <TableCell>{plan.plan?.name || 'N/A'}</TableCell>
                        <TableCell>{endDate ? endDate.toLocaleDateString('vi-VN') : '—'}</TableCell>
                        <TableCell>
                          <Chip
                            label={isExpired ? 'Hết hạn' : 'Hoạt động'}
                            color={isExpired ? 'warning' : 'success'}
                            size="small"
                            variant="outlined"
                          />
                        </TableCell>
                      </TableRow>
                    ));
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )
        )}

        {tab === 1 && (
          <Box sx={{ textAlign: 'center', pt: 6 }}>
            <IdentificationCard size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
            <Typography color="text.secondary" sx={{ mb: 1 }}>
              Thẻ khách được quản lý tự động qua luồng tạo phiên đỗ xe
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Khi nhân viên nhấn "Phát thẻ khách" ở màn hình nhập xe, hệ thống sẽ tự động chọn thẻ rỗi trong kho và gán cho phiên đậu xe.
              Khi xe ra, thẻ sẽ được thu hồi lại về kho tự động.
            </Typography>
          </Box>
        )}
      </Box>

      {/* Register Dialog */}
      <RegisterCardDialog
        open={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onSuccess={() => {
          setIsRegisterOpen(false);
          showToast('Đăng ký thẻ thành công');
          fetchUsers();
        }}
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
