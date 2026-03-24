import { useState, useEffect } from 'react';
import {
  Box, Typography, Button, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, Paper, Chip, CircularProgress,
  Snackbar, Alert, Tabs, Tab,
} from '@mui/material';
import { IdentificationCard, Plus } from '@phosphor-icons/react';
import RegisterCardDialog from './RegisterCardDialog';
import { listUsers } from '../../../services/api/userService';
import { getAllMemberships } from '../../../services/api/membershipService';
import { listMembershipCards, listGuestCards } from '../../../services/api/cardService';

export default function CardManagementPage() {
  const [tab, setTab] = useState(0);
  const [users, setUsers] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [memberCards, setMemberCards] = useState([]);
  const [guestCards, setGuestCards] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [uRes, mRes, mcRes, gcRes] = await Promise.all([
        listUsers().catch(() => ({ data: [] })),
        getAllMemberships().catch(() => ({ data: [] })),
        listMembershipCards().catch(() => ({ data: [] })),
        listGuestCards().catch(() => ({ data: [] })),
      ]);

      setUsers(Array.isArray(uRes) ? uRes : (uRes.data || []));
      setMemberships(Array.isArray(mRes) ? mRes : (mRes.data || []));
      setMemberCards(Array.isArray(mcRes) ? mcRes : (mcRes.data || []));
      setGuestCards(Array.isArray(gcRes) ? gcRes : (gcRes.data || []));
    } catch (err) {
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  function showToast(message, severity = 'success') {
    setToast({ open: true, message, severity });
  }

  // Helpers to get user and plan details
  const getUserById = (uid) => users.find(u => u.user_id === uid);
  const getPlanById = (pid) => memberships.find(m => (m.membership_id === pid || m._id === pid));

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
          ) : memberCards.length === 0 ? (
            <Box sx={{ textAlign: 'center', pt: 6 }}>
              <IdentificationCard size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
              <Typography color="text.secondary">Chưa có thẻ thành viên nào trong hệ thống</Typography>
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
                  {memberCards.map((card) => {
                    const user = getUserById(card.assigned_user_id);
                    const plan = user?.membership_plan || {};
                    const planDetails = getPlanById(plan.plan);
                    const planName = plan.plan?.name || planDetails?.name || '—';
                    const endDate = plan.end_date ? new Date(plan.end_date) : null;
                    const isExpired = endDate && endDate < new Date();
                    
                    return (
                      <TableRow key={card.card_id} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{card.card_id}</TableCell>
                        <TableCell>
                          {user ? (user.profile?.full_name || user.user_name || user.user_id) : <Typography variant="body2" color="text.secondary" fontStyle="italic">Chưa cấp</Typography>}
                        </TableCell>
                        <TableCell>{user?.profile?.phone || '—'}</TableCell>
                        <TableCell>{planName}</TableCell>
                        <TableCell>{endDate ? endDate.toLocaleDateString('vi-VN') : '—'}</TableCell>
                        <TableCell>
                          {card.status === 'available' ? (
                            <Chip label="Sẵn sàng" color="info" size="small" variant="outlined" />
                          ) : card.status === 'disabled' ? (
                            <Chip label="Vô hiệu hóa" color="error" size="small" variant="outlined" />
                          ) : isExpired ? (
                            <Chip label="Hết hạn" color="warning" size="small" variant="outlined" />
                          ) : (
                            <Chip label="Hoạt động" color="success" size="small" variant="outlined" />
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )
        )}

        {tab === 1 && (
          loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}><CircularProgress /></Box>
          ) : guestCards.length === 0 ? (
            <Box sx={{ textAlign: 'center', pt: 6 }}>
              <IdentificationCard size={48} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
              <Typography color="text.secondary" sx={{ mb: 1 }}>
                Chưa có thẻ khách nào trong hệ thống
              </Typography>
            </Box>
          ) : (
            <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'grey.200' }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: 'grey.50' }}>
                    <TableCell sx={{ fontWeight: 600 }}>Mã thẻ RFID</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Mô tả</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Ngày tạo</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Trạng thái</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {guestCards.map((card) => (
                    <TableRow key={card.card_id} hover>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{card.card_id}</TableCell>
                      <TableCell>{card.description || '—'}</TableCell>
                      <TableCell>{card.created_at ? new Date(card.created_at).toLocaleDateString('vi-VN') : '—'}</TableCell>
                      <TableCell>
                        <Chip
                          label={card.status === 'active' ? 'Hoạt động' : card.status}
                          color={card.status === 'active' ? 'success' : 'default'}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )
        )}
      </Box>

      {/* Register Dialog */}
      <RegisterCardDialog
        open={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onSuccess={() => {
          setIsRegisterOpen(false);
          showToast('Đăng ký thẻ thành công');
          fetchData();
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
