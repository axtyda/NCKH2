import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  Chip,
  Alert,
  Snackbar,
  Grid,
  Tab,
  Tabs,
  CardContent,
  CardActions,
  Dialog,
  TextField,
  Card,
  MenuItem
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import { Users, Plus, WarningCircle } from '@phosphor-icons/react';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Visibility as VisibilityIcon,
  CardMembership as CardMembershipIcon,
  DoNotDisturbOn as RevokeIcon,
} from '@mui/icons-material';
import adminService from '../../../services/adminService';
import userService from '../../../services/userService';
import membershipService from '../../../services/membershipService';



export default function UserManagement() {
  // --- User States ---
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState('create');
  const [currentUser, setCurrentUser] = useState(null);

  // --- Admin States ---
  const [admins, setAdmins] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [selectedAdmins, setSelectedAdmins] = useState([]);
  const [adminDialogOpen, setAdminDialogOpen] = useState(false);
  const [adminDialogMode, setAdminDialogMode] = useState('create');
  const [currentAdmin, setCurrentAdmin] = useState(null);

  // --- Grant Membership States ---
  const [availablePlans, setAvailablePlans] = useState([]);
  const [grantDialogOpen, setGrantDialogOpen] = useState(false);
  const [grantTargetUser, setGrantTargetUser] = useState(null);
  const [confirmRevoke, setConfirmRevoke] = useState({ open: false, user: null });

  // --- Common States ---
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [tabValue, setTabValue] = useState(0); // 0: users, 1: admins
  const [adminUser, setAdminUser] = useState(null);

  // --- Search & Filter States ---
  const [userSearchText, setUserSearchText] = useState('');
  const [userFilterMembership, setUserFilterMembership] = useState('all');

  const [adminSearchText, setAdminSearchText] = useState('');

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [viewDialogData, setViewDialogData] = useState(null); // { type: 'user' | 'admin', data: obj }

  // --- Confirm Delete States ---
  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    id: null,
    type: 'user',
    title: '',
    message: ''
  });

  const handleOpenView = (type, data) => {
    setViewDialogData({ type, data });
    setViewDialogOpen(true);
  };

  // Get current user from localStorage
  useEffect(() => {
    const userStr = localStorage.getItem('currentUser');
    if (userStr) {
      setAdminUser(JSON.parse(userStr));
    }
  }, []);

  // Fetch users & auto-fetch admins + plans if super admin
  useEffect(() => {
    fetchUsers();
    fetchPlans();

    const userStr = localStorage.getItem('currentUser');
    if (userStr) {
      const u = JSON.parse(userStr);
      if (u.super_admin) fetchAdmins();
    }
  }, []);

  const fetchPlans = async () => {
    try {
      const res = await membershipService.getMemberships();
      setAvailablePlans(Array.isArray(res) ? res : (res.data || []));
    } catch {
      // silently fail - plans are optional
    }
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await userService.getUsers();
      setUsers(response.data || []);
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const fetchAdmins = async () => {
    setAdminLoading(true);
    try {
      const response = await adminService.getAdmins();
      setAdmins(response.data || []);
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    } finally {
      setAdminLoading(false);
    }
  };

  // --- Search computations ---
  const filteredUsers = users.filter(u => {
    const searchLower = userSearchText.toLowerCase();
    const textMatch =
      (u.profile?.full_name || '').toLowerCase().includes(searchLower) ||
      (u.profile?.email || '').toLowerCase().includes(searchLower) ||
      (u.profile?.phone?.toString() || '').includes(searchLower);

    const membershipStat = u.membership_plan?.status === 'yes' ? 'active' : 'none';
    const memMatch = userFilterMembership === 'all' || membershipStat === userFilterMembership;

    return textMatch && memMatch;
  });

  const filteredAdmins = admins.filter(a => {
    // Hide super admins from the grid completely
    if (a.super_admin) return false;

    const searchLower = adminSearchText.toLowerCase();
    const textMatch =
      (a.profile?.full_name || '').toLowerCase().includes(searchLower) ||
      (a.profile?.email || '').toLowerCase().includes(searchLower) ||
      (a.user_name || '').toLowerCase().includes(searchLower);

    return textMatch;
  });

  // --- User Handlers ---
  const handleCreateUser = () => {
    setDialogMode('create');
    setCurrentUser({
      user_name: '',
      password: '',
      profile: { full_name: '', phone: '', email: '', address: '', sex: 'male', date_of_birth: new Date() }
    });
    setDialogOpen(true);
  };

  const handleEditUser = (user) => {
    setDialogMode('edit');
    setCurrentUser({
      ...user,
      password: '' // default to blank so we don't send hashes
    });
    setDialogOpen(true);
  };

  const promptDeleteUser = (userId) => {
    setConfirmDelete({
      open: true,
      id: userId,
      type: 'user',
      title: 'Xóa Người dùng',
      message: 'Bạn có chắc chắn muốn xóa người dùng này không? Hành động này không thể hoàn tác.'
    });
  };

  const handleSaveUser = async (userDataRaw) => {
    try {
      const userData = { ...userDataRaw };
      if (dialogMode === 'edit' && !userData.password) {
        delete userData.password;
      }

      // Backend rejects update requests containing these fields for security reasons
      delete userData.membership_plan;
      delete userData.rfid_cards;

      if (dialogMode === 'create') {
        await userService.createUser(userData);
        setSnackbar({ open: true, message: 'Thêm người dùng thành công', severity: 'success' });
      } else {
        await userService.updateUser(currentUser.user_id, userData);
        setSnackbar({ open: true, message: 'Cập nhật người dùng thành công', severity: 'success' });
      }
      setDialogOpen(false);
      fetchUsers();
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    }
  };

  const handleRevokeMembership = async () => {
    if (!confirmRevoke.user) return;
    try {
      await membershipService.revokeMembership(confirmRevoke.user.user_id);
      setSnackbar({ open: true, message: 'Thu hồi gói thành viên thành công', severity: 'success' });
      setConfirmRevoke({ open: false, user: null });
      fetchUsers();
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    }
  };

  // --- Admin Handlers ---
  const handleCreateAdmin = () => {
    setAdminDialogMode('create');
    setCurrentAdmin({
      user_name: '',
      password: '',
      super_admin: 'false',
      profile: { full_name: '', phone: '', email: '', address: '', sex: 'male', date_of_birth: new Date() }
    });
    setAdminDialogOpen(true);
  };

  const handleEditAdmin = (admin) => {
    setAdminDialogMode('edit');
    setCurrentAdmin({
      ...admin,
      password: '', // do not populate password hash
      super_admin: String(admin.super_admin === true) // convert to string for select component
    });
    setAdminDialogOpen(true);
  };

  const promptDeleteAdmin = (adminId) => {
    // Prevent self-deletion
    if (adminId === adminUser?.admin_id) {
      setSnackbar({ open: true, message: "Bạn không thể tự xóa chính mình", severity: 'error' });
      return;
    }
    setConfirmDelete({
      open: true,
      id: adminId,
      type: 'admin',
      title: 'Xóa Quản trị viên',
      message: 'Bạn có chắc chắn muốn xóa quản trị viên này không? Hành động này không thể hoàn tác.'
    });
  };

  const handleConfirmDelete = async () => {
    const { id, type } = confirmDelete;
    try {
      if (type === 'user') {
        await userService.deleteUser(id);
        setSnackbar({ open: true, message: 'Xóa người dùng thành công', severity: 'success' });
        fetchUsers();
      } else if (type === 'admin') {
        await adminService.deleteAdmin(id);
        setSnackbar({ open: true, message: 'Xóa quản trị viên thành công', severity: 'success' });
        fetchAdmins();
      }
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    } finally {
      setConfirmDelete({ ...confirmDelete, open: false, id: null });
    }
  };

  const handleSaveAdmin = async (adminDataRaw) => {
    try {
      // Force super_admin to false for any created/edited admin 
      const adminData = {
        ...adminDataRaw,
        super_admin: false
      };

      // if editing and password is empty, remove it so it doesn't get updated to blank
      if (adminDialogMode === 'edit' && !adminData.password) {
        delete adminData.password;
      }

      if (adminDialogMode === 'create') {
        await adminService.createAdmin(adminData);
        setSnackbar({ open: true, message: 'Thêm quản trị viên thành công', severity: 'success' });
      } else {
        await adminService.updateAdmin(currentAdmin.admin_id, adminData);
        setSnackbar({ open: true, message: 'Cập nhật quản trị viên thành công', severity: 'success' });

        // if self-updating, sync current user to localStorage (to refresh super_admin state if needed)
        if (currentAdmin.admin_id === adminUser.admin_id) {
          const authUpdate = { ...adminUser, user_name: adminData.user_name, super_admin: adminData.super_admin };
          localStorage.setItem('currentUser', JSON.stringify(authUpdate));
          setAdminUser(authUpdate);
        }
      }
      setAdminDialogOpen(false);
      fetchAdmins();
    } catch (error) {
      setSnackbar({ open: true, message: error.message, severity: 'error' });
    }
  };

  // --- Columns Definition ---
  const userColumns = [
    {
      field: 'profile_full_name', headerName: 'Họ và tên', width: 200,
      renderCell: (params) => params.row.profile?.full_name || ''
    },
    {
      field: 'rfid_cards', headerName: 'Thẻ RFID', width: 250,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', flexWrap: 'wrap', gap: 0.5 }}>
          {params.value && params.value.map((card, index) => (
            <Chip key={index} label={card} size="small" sx={{ mr: 0.5 }} />
          ))}
        </Box>
      )
    },
    {
      field: 'membership_plan_name', headerName: 'Tên gói', width: 220,
      renderCell: (params) => {
        const mp = params.row.membership_plan;
        if (!mp || mp.status !== 'yes') return <Chip label="Không có" color="default" size="small" />;
        const planObj = availablePlans.find(p => p._id === mp.plan || p.membership_id === mp.plan);
        const endDate = mp.end_date ? new Date(mp.end_date) : null;
        const isExpired = endDate && endDate < new Date();
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: '100%' }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {planObj?.name || 'Gói ẩn danh'}
            </Typography>
            <Chip
              label={isExpired ? 'Hết hạn' : 'Hoạt động'}
              color={isExpired ? 'error' : 'success'}
              size="small"
              sx={{ height: 20, fontSize: '0.65rem' }}
            />
          </Box>
        );
      }
    },
    {
      field: 'membership_start_date', headerName: 'Ngày cấp', width: 130,
      renderCell: (params) => {
        const d = params.row.membership_plan?.start_date;
        return d ? new Date(d).toLocaleDateString('vi-VN') : '—';
      }
    },
    {
      field: 'membership_end_date', headerName: 'Ngày hết hạn', width: 130,
      renderCell: (params) => {
        const d = params.row.membership_plan?.end_date;
        return d ? new Date(d).toLocaleDateString('vi-VN') : '—';
      }
    },
    {
      field: 'actions', headerName: 'Hành động', width: 180,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <IconButton size="small" onClick={() => handleOpenView('user', params.row)} title="Xem chi tiết" color="info">
            <VisibilityIcon />
          </IconButton>
          <IconButton size="small" onClick={() => handleEditUser(params.row)} title="Chỉnh sửa">
            <EditIcon />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => { setGrantTargetUser(params.row); setGrantDialogOpen(true); }}
            title="Cấp gói thành viên"
            color="secondary"
          >
            <CardMembershipIcon />
          </IconButton>
          {params.row.membership_plan?.status === 'yes' && (
            <IconButton
              size="small"
              onClick={() => setConfirmRevoke({ open: true, user: params.row })}
              title="Thu hồi gói thành viên"
              color="warning"
            >
              <RevokeIcon />
            </IconButton>
          )}
          <IconButton size="small" onClick={() => promptDeleteUser(params.row.user_id)} title="Xóa" color="error">
            <DeleteIcon />
          </IconButton>
        </Box>
      )
    }
  ];

  const adminColumns = [
    {
      field: 'profile_full_name', headerName: 'Họ và tên', width: 250,
      renderCell: (params) => params.row.profile?.full_name || ''
    },
    {
      field: 'actions', headerName: 'Hành động', width: 150,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <IconButton size="small" onClick={() => handleOpenView('admin', params.row)} title="Xem chi tiết" color="info">
            <VisibilityIcon />
          </IconButton>
          <IconButton size="small" onClick={() => handleEditAdmin(params.row)} title="Chỉnh sửa">
            <EditIcon />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => promptDeleteAdmin(params.row.admin_id)}
            title="Xóa"
            color="error"
            disabled={params.row.admin_id === adminUser?.admin_id}
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      )
    }
  ];

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
    if (newValue === 1 && admins.length === 0 && adminUser?.super_admin) {
      fetchAdmins();
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <Users size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý Người dùng
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        {tabValue === 0 && (
          <Button
            variant="contained"
            startIcon={<Plus size={18} weight="bold" />}
            onClick={handleCreateUser}
            sx={{ textTransform: 'none' }}
          >
            Thêm người dùng
          </Button>
        )}
        {tabValue === 1 && adminUser?.super_admin && (
          <Button
            variant="contained"
            startIcon={<Plus size={18} weight="bold" />}
            onClick={handleCreateAdmin}
            sx={{ textTransform: 'none' }}
          >
            Thêm quản trị viên
          </Button>
        )}
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', backgroundColor: '#fff', px: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange}>
          <Tab label="Khách hàng" />
          {adminUser?.super_admin && (
            <Tab label="Quản trị viên" />
          )}
        </Tabs>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3, backgroundColor: '#FAFBFC' }}>
        {/* USERS TAB */}
        {tabValue === 0 && (
          <Card sx={{ border: '1px solid', borderColor: 'grey.200', boxShadow: 'none' }}>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                <Box sx={{ width: 320 }}>
                  <TextField
                    label="Tìm kiếm Tên, Email, SĐT..."
                    value={userSearchText}
                    onChange={(e) => setUserSearchText(e.target.value)}
                    fullWidth
                    size="small"
                  />
                </Box>
                <Box sx={{ width: 220 }}>
                  <TextField select
                    label="Gói thẻ"
                    value={userFilterMembership}
                    onChange={(e) => setUserFilterMembership(e.target.value)}
                    fullWidth
                    size="small"
                  >
                    <MenuItem value="all">Tất cả</MenuItem>
                    <MenuItem value="active">Hoạt động</MenuItem>
                    <MenuItem value="none">Không có</MenuItem>
                  </TextField>
                </Box>
              </Box>

              <Box sx={{ height: 500, width: '100%' }}>
                <DataGrid
                  rows={filteredUsers}
                  columns={userColumns}
                  loading={loading}
                  pageSize={10}
                  getRowId={(row) => row.user_id}
                  onRowSelectionModelChange={(newSelection) => setSelectedUsers(newSelection)}
                  disableSelectionOnClick
                />
              </Box>
            </CardContent>
          </Card>
        )}

        {/* ADMINS TAB */}
        {tabValue === 1 && adminUser?.super_admin && (
          <Card sx={{ border: '1px solid', borderColor: 'grey.200', boxShadow: 'none' }}>
            <CardContent>
              <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                <Box sx={{ width: 320 }}>
                  <TextField
                    label="Tìm kiếm Tên, Email, Username..."
                    value={adminSearchText}
                    onChange={(e) => setAdminSearchText(e.target.value)}
                    fullWidth
                    size="small"
                  />
                </Box>
              </Box>

              <Box sx={{ height: 500, width: '100%' }}>
                <DataGrid
                  rows={filteredAdmins}
                  columns={adminColumns}
                  loading={adminLoading}
                  pageSize={10}
                  getRowId={(row) => row.admin_id}
                  onRowSelectionModelChange={(newSelection) => setSelectedAdmins(newSelection)}
                  disableSelectionOnClick
                />
              </Box>
            </CardContent>
          </Card>
        )}
      </Box>

      {/* User Create/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={dialogMode === 'create' ? 'Thêm Người dùng' : 'Cập nhật Người dùng'}
        maxWidth="md"
      >
        <UserForm user={currentUser} onSave={handleSaveUser} onCancel={() => setDialogOpen(false)} isEdit={dialogMode === 'edit'} />
      </Dialog>

      {/* Admin Create/Edit Dialog */}
      <Dialog
        open={adminDialogOpen}
        onClose={() => setAdminDialogOpen(false)}
        title={adminDialogMode === 'create' ? 'Thêm Quản trị viên' : 'Cập nhật Quản trị viên'}
        maxWidth="md"
      >
        <AdminForm admin={currentAdmin} onSave={handleSaveAdmin} onCancel={() => setAdminDialogOpen(false)} isEdit={adminDialogMode === 'edit'} />
      </Dialog>

      {/* Details View Dialog */}
      <DetailsViewDialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        data={viewDialogData}
      />

      {/* Confirm Delete Dialog */}
      <Dialog
        open={confirmDelete.open}
        onClose={() => setConfirmDelete({ ...confirmDelete, open: false })}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: { borderRadius: 2, p: 1, boxShadow: '0 8px 24px rgba(0,0,0,0.1)' }
        }}
      >
        <Box sx={{ p: 3, textAlign: 'center' }}>
          <WarningCircle size={72} weight="fill" style={{ color: 'var(--color-error-main)', margin: '0 auto 16px' }} />
          <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
            {confirmDelete.title}
          </Typography>
          <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
            {confirmDelete.message}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2 }}>
            <Button onClick={() => setConfirmDelete({ ...confirmDelete, open: false })} variant="outlined" color="inherit" sx={{ width: '130px', fontWeight: 'bold' }}>
              Hủy
            </Button>
            <Button onClick={handleConfirmDelete} variant="contained" color="error" sx={{ width: '130px', fontWeight: 'bold' }}>
              Xóa
            </Button>
          </Box>
        </Box>
      </Dialog>

      {/* Confirm Revoke Dialog */}
      <Dialog
        open={confirmRevoke.open}
        onClose={() => setConfirmRevoke({ open: false, user: null })}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: { borderRadius: 2, p: 1, boxShadow: '0 8px 24px rgba(0,0,0,0.1)' }
        }}
      >
        <Box sx={{ p: 3, textAlign: 'center' }}>
          <WarningCircle size={72} weight="fill" style={{ color: 'orange', margin: '0 auto 16px' }} />
          <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
            Thu hồi Gói thành viên
          </Typography>
          <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
            Bạn có chắc muốn thu hồi gói của khách hàng <strong>{confirmRevoke.user?.profile?.full_name || confirmRevoke.user?.user_name}</strong>?
            Thao tác này sẽ hủy trạng thái hội viên ngay lập tức.
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2 }}>
            <Button onClick={() => setConfirmRevoke({ open: false, user: null })} variant="outlined" color="inherit" sx={{ width: '130px', fontWeight: 'bold' }}>
              Hủy
            </Button>
            <Button onClick={handleRevokeMembership} variant="contained" color="warning" sx={{ width: '130px', fontWeight: 'bold' }}>
              Thu hồi
            </Button>
          </Box>
        </Box>
      </Dialog>

      {/* Grant Membership Dialog */}
      <GrantMembershipDialog
        open={grantDialogOpen}
        onClose={() => { setGrantDialogOpen(false); setGrantTargetUser(null); }}
        user={grantTargetUser}
        plans={availablePlans}
        onSuccess={() => { setGrantDialogOpen(false); setGrantTargetUser(null); fetchUsers(); setSnackbar({ open: true, message: 'Cấp gói thành viên thành công!', severity: 'success' }); }}
        onError={(msg) => setSnackbar({ open: true, message: msg, severity: 'error' })}
      />

      {/* Snackbar */}
      <Snackbar open={snackbar.open} autoHideDuration={6000} onClose={() => setSnackbar({ ...snackbar, open: false })}>
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

// Custom View Dialog
function DetailsViewDialog({ open, onClose, data }) {
  if (!data || !data.data) return null;
  const item = data.data;
  const isUser = data.type === 'user';

  return (
    <Dialog open={open} onClose={onClose} title={isUser ? 'Chi tiết Người dùng' : 'Chi tiết Quản trị viên'} maxWidth="sm">
      <Box sx={{ p: 4, minWidth: 400 }}>
        <Typography variant="h6" sx={{ mb: 2, borderBottom: '1px solid #ccc', pb: 1 }}>
          {isUser ? 'Chi tiết Người dùng' : 'Chi tiết Quản trị viên'}
        </Typography>

        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', fontWeight: 'bold' }}>
          Thông tin Tài khoản
        </Typography>
        <Typography><strong>ID:</strong> {isUser ? item.user_id : item.admin_id}</Typography>
        <Typography sx={{ mb: 2 }}><strong>Tên đăng nhập:</strong> {item.user_name || 'Không có'}</Typography>

        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', fontWeight: 'bold' }}>
          {isUser ? 'Hồ sơ Khách hàng' : 'Hồ sơ Quản trị viên'}
        </Typography>
        <Typography><strong>Họ và tên:</strong> {item.profile?.full_name}</Typography>
        <Typography><strong>Email:</strong> {item.profile?.email}</Typography>
        <Typography><strong>Số điện thoại:</strong> {item.profile?.phone ? (String(item.profile.phone).startsWith('0') || String(item.profile.phone).startsWith('+') ? String(item.profile.phone) : '0' + item.profile.phone) : ''}</Typography>
        <Typography><strong>Giới tính:</strong> {item.profile?.sex === 'male' ? 'Nam' : 'Nữ'}</Typography>
        <Typography sx={{ mb: 2 }}><strong>Địa chỉ:</strong> {item.profile?.address}</Typography>

        {isUser && (
          <>
            <Typography variant="subtitle2" sx={{ mb: 1, mt: 2, color: 'text.secondary', fontWeight: 'bold' }}>
              Quyền lợi \& Thẻ
            </Typography>
            <Typography><strong>Trạng thái Gói thẻ:</strong> {item.membership_plan?.status === 'yes' ? 'Hoạt động' : 'Không có'}</Typography>
            <Typography><strong>Thẻ RFID sở hữu:</strong> {item.rfid_cards?.join(', ') || 'Chưa đăng ký'}</Typography>
          </>
        )}
      </Box>
      <CardActions sx={{ mt: 2, justifyContent: 'flex-end', px: 4, pb: 4 }}>
        <Button onClick={onClose} variant="contained" color="primary">Đóng</Button>
      </CardActions>
    </Dialog>
  );
}

// User Form Component
function UserForm({ user, onSave, onCancel, isEdit }) {
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (!user) {
      setFormData({});
      return;
    }
    const cloned = { ...user, profile: { ...(user.profile || {}) } };
    if (cloned.profile.phone) {
      const p = String(cloned.profile.phone);
      if (!p.startsWith('0') && !p.startsWith('+')) {
        cloned.profile.phone = '0' + p;
      }
    }
    setFormData(cloned);
  }, [user]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2, p: 3 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>{isEdit ? 'Cập nhật Người dùng' : 'Thêm Người dùng'}</Typography>

      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Tài khoản truy cập
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Tên đăng nhập (Tùy chọn)"
            value={formData.user_name || ''}
            onChange={(e) => handleChange('user_name', e.target.value)}
            fullWidth
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label={isEdit ? "Mật khẩu (Để trống nếu không đổi)" : "Mật khẩu"}
            type="password"
            value={formData.password || ''}
            onChange={(e) => handleChange('password', e.target.value)}
            fullWidth
            required={!isEdit}
            size="small"
          />
        </Grid>
      </Grid>

      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Hồ sơ cá nhân
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Họ và tên"
            value={formData.profile?.full_name || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, full_name: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Email"
            type="email"
            value={formData.profile?.email || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, email: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Số điện thoại"
            value={formData.profile?.phone || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, phone: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField select
            label="Giới tính"
            value={formData.profile?.sex || 'male'}
            onChange={(e) => handleChange('profile', { ...formData.profile, sex: e.target.value })}
            fullWidth
            size="small"
          >
            <MenuItem value="male">Nam</MenuItem>
            <MenuItem value="female">Nữ</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12}>
          <TextField
            label="Địa chỉ"
            value={formData.profile?.address || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, address: e.target.value })}
            fullWidth
            multiline
            rows={2}
            size="small"
          />
        </Grid>
      </Grid>

      <CardActions sx={{ mt: 3, justifyContent: 'flex-end', px: 0 }}>
        <Button onClick={onCancel} variant="outlined" color="inherit">Hủy bỏ</Button>
        <Button type="submit" variant="contained" color="primary">
          {isEdit ? 'Lưu thay đổi' : 'Thêm mới'}
        </Button>
      </CardActions>
    </Box>
  );
}

// Admin Form Component
function AdminForm({ admin, onSave, onCancel, isEdit }) {
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (!admin) {
      setFormData({});
      return;
    }
    const cloned = { ...admin, profile: { ...(admin.profile || {}) } };
    if (cloned.profile.phone) {
      const p = String(cloned.profile.phone);
      if (!p.startsWith('0') && !p.startsWith('+')) {
        cloned.profile.phone = '0' + p;
      }
    }
    setFormData(cloned);
  }, [admin]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2, p: 3 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>{isEdit ? 'Cập nhật Quản trị viên' : 'Thêm Quản trị viên'}</Typography>

      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Tài khoản truy cập
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Tên đăng nhập"
            value={formData.user_name || ''}
            onChange={(e) => handleChange('user_name', e.target.value)}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label={isEdit ? "Mật khẩu (Để trống nếu không đổi)" : "Mật khẩu"}
            type="password"
            value={formData.password || ''}
            onChange={(e) => handleChange('password', e.target.value)}
            fullWidth
            required={!isEdit}
            size="small"
          />
        </Grid>
      </Grid>

      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Hồ sơ quản trị
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Họ và tên"
            value={formData.profile?.full_name || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, full_name: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Email"
            type="email"
            value={formData.profile?.email || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, email: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Số điện thoại"
            value={formData.profile?.phone || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, phone: e.target.value })}
            fullWidth
            required
            size="small"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField select
            label="Giới tính"
            value={formData.profile?.sex || 'male'}
            onChange={(e) => handleChange('profile', { ...formData.profile, sex: e.target.value })}
            fullWidth
            size="small"
          >
            <MenuItem value="male">Nam</MenuItem>
            <MenuItem value="female">Nữ</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12}>
          <TextField
            label="Địa chỉ"
            value={formData.profile?.address || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, address: e.target.value })}
            fullWidth
            multiline
            rows={2}
            size="small"
          />
        </Grid>
      </Grid>

      <CardActions sx={{ mt: 3, justifyContent: 'flex-end', px: 0 }}>
        <Button onClick={onCancel} variant="outlined" color="inherit">Hủy bỏ</Button>
        <Button type="submit" variant="contained" color="primary">
          {isEdit ? 'Lưu thay đổi' : 'Thêm mới'}
        </Button>
      </CardActions>
    </Box>
  );
}

// Grant Membership Dialog
// Helper: đọc giá từ cả số thuần tuý lẫn dạng Decimal128 object của MongoDB
const parseDecimal = (val) => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Number(val);
  if (typeof val === 'object' && val.$numberDecimal) return Number(val.$numberDecimal);
  return Number(String(val)) || 0;
};

function GrantMembershipDialog({ open, onClose, user, plans, onSuccess, onError }) {
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [rfidInput, setRfidInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && user) {
      setSelectedPlanId('');
      setRfidInput('');
      
      // Mặc định ngày bắt đầu là hôm nay
      let defaultStart = new Date();
      
      // Nếu user đang có gói còn hạn, tự động đề xuất ngày bắt đầu nối tiếp
      if (user.membership_plan?.status === 'yes' && user.membership_plan.end_date) {
        const currentEnd = new Date(user.membership_plan.end_date);
        if (currentEnd > defaultStart) {
          defaultStart = currentEnd;
        }
      }
      
      setStartDate(defaultStart.toISOString().split('T')[0]);
    }
  }, [open, user]);

  if (!user) return null;

  const selectedPlan = plans.find(p => (p.membership_id || p._id) === selectedPlanId);
  const computedEndDate = () => {
    if (!selectedPlan || !startDate) return null;
    const d = new Date(startDate);
    d.setMonth(d.getMonth() + (selectedPlan.stat?.duration || 1));
    return d.toLocaleDateString('vi-VN');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPlanId) return;
    setSubmitting(true);
    try {
      const plan = plans.find(p => (p.membership_id || p._id) === selectedPlanId);
      const start = new Date(startDate);
      const end = new Date(startDate);
      end.setMonth(end.getMonth() + (plan?.stat?.duration || 1));

      const payload = {
        plan: plan?._id,
        start_date: start.toISOString(),
        end_date: end.toISOString(),
      };

      // Nếu admin nhập mã thẻ RFID, truyền lên để gán thẻ vật lý từ kho
      if (rfidInput.trim()) {
        payload.rfid = rfidInput.trim();
      }

      await membershipService.grantMembership(user.user_id, payload);
      onSuccess();
    } catch (err) {
      onError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit} sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ mb: 0.5, fontWeight: 700 }}>
          Cấp Gói Thành viên
        </Typography>
        <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
          Cho khách hàng: <strong>{user.profile?.full_name || user.user_name}</strong>
        </Typography>

        {user.membership_plan?.status === 'yes' && user.membership_plan.end_date && (
          <Alert severity="info" sx={{ mb: 3, py: 0.5 }}>
            Hội viên đang có gói đến <strong>{new Date(user.membership_plan.end_date).toLocaleDateString('vi-VN')}</strong>. Ngày bắt đầu đã được tự động dời để gia hạn.
          </Alert>
        )}

        <Grid container spacing={2}>
          <Grid item xs={12}>
            <TextField
              select
              label="Chọn gói thành viên"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              fullWidth
              required
              size="small"
              sx={{ minWidth: 400 }}
              InputLabelProps={{ shrink: true }}
            >
              {plans.length === 0 && (
                <MenuItem value="" disabled>Không có gói nào (tạo gói trước)</MenuItem>
              )}
              {plans.map(p => (
                <MenuItem key={p.membership_id || p._id} value={p.membership_id || p._id}>
                  {p.name} — {p.stat?.duration} tháng — {parseDecimal(p.stat?.price).toLocaleString('vi-VN')} ₫
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Ngày bắt đầu"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              fullWidth
              size="small"
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Mã thẻ RFID"
              value={rfidInput}
              onChange={(e) => setRfidInput(e.target.value)}
              fullWidth
              size="small"
              placeholder={user.rfid_cards?.[0] || "Ví dụ: TEST-CARD-001"}
              helperText={user.rfid_cards?.length > 0 ? "Để trống để tiếp tục sử dụng thẻ cũ." : "Để trống để tự động sinh RFID ảo."}
            />
          </Grid>
          {selectedPlan && (
            <Grid item xs={12}>
              <Box sx={{ p: 1.5, bgcolor: 'primary.lighter', borderRadius: 1 }}>
                <Typography variant="body2" color="primary.dark">
                  📅 Ngày kết thúc dự kiến: <strong>{computedEndDate()}</strong>
                </Typography>
              </Box>
            </Grid>
          )}
        </Grid>

        <CardActions sx={{ mt: 3, justifyContent: 'flex-end', px: 0 }}>
          <Button onClick={onClose} variant="outlined" color="inherit" disabled={submitting}>Hủy bỏ</Button>
          <Button type="submit" variant="contained" color="primary" disabled={submitting || !selectedPlanId}>
            {submitting ? 'Đang cấp...' : 'Xác nhận Cấp gói'}
          </Button>
        </CardActions>
      </Box>
    </Dialog>
  );
}

