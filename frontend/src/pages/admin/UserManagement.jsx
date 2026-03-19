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
  CardActions
} from '@mui/material';
import {
  DataGrid,
  Dialog,
  TextField,
  Select,
  Card
} from '../../components/ui';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Visibility as VisibilityIcon
} from '@mui/icons-material';
import userService from '../../services/userService';
import adminService from '../../services/adminService';

const membershipPlans = [
  { value: 'basic', label: 'Basic' },
  { value: 'premium', label: 'Premium' },
  { value: 'vip', label: 'VIP' }
];

const userStatuses = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' }
];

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

  // --- Common States ---
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [tabValue, setTabValue] = useState(0); // 0: users, 1: admins
  const [adminUser, setAdminUser] = useState(null);

  // --- Search & Filter States ---
  const [userSearchText, setUserSearchText] = useState('');
  const [userFilterMembership, setUserFilterMembership] = useState('all');

  const [adminSearchText, setAdminSearchText] = useState('');
  const [adminFilterSuper, setAdminFilterSuper] = useState('all');

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [viewDialogData, setViewDialogData] = useState(null); // { type: 'user' | 'admin', data: obj }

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

  // Fetch users & auto-fetch admins if super admin
  useEffect(() => {
    fetchUsers();
    
    const userStr = localStorage.getItem('currentUser');
    if (userStr) {
      const u = JSON.parse(userStr);
      if (u.super_admin) fetchAdmins();
    }
  }, []);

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
    const searchLower = adminSearchText.toLowerCase();
    const textMatch = 
      (a.profile?.full_name || '').toLowerCase().includes(searchLower) ||
      (a.profile?.email || '').toLowerCase().includes(searchLower) ||
      (a.user_name || '').toLowerCase().includes(searchLower);

    const superAdminFlag = a.super_admin ? 'true' : 'false';
    const superMatch = adminFilterSuper === 'all' || superAdminFlag === adminFilterSuper;

    return textMatch && superMatch;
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

  const handleDeleteUser = async (userId) => {
    if (window.confirm('Are you sure you want to delete this user?')) {
      try {
        await userService.deleteUser(userId);
        setSnackbar({ open: true, message: 'User deleted successfully', severity: 'success' });
        fetchUsers();
      } catch (error) {
        setSnackbar({ open: true, message: error.message, severity: 'error' });
      }
    }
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
        setSnackbar({ open: true, message: 'User created successfully', severity: 'success' });
      } else {
        await userService.updateUser(currentUser.user_id, userData);
        setSnackbar({ open: true, message: 'User updated successfully', severity: 'success' });
      }
      setDialogOpen(false);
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

  const handleDeleteAdmin = async (adminId) => {
    // Prevent self-deletion
    if (adminId === adminUser?.admin_id) {
      setSnackbar({ open: true, message: "You cannot delete yourself", severity: 'error' });
      return;
    }
    if (window.confirm('Are you sure you want to delete this admin?')) {
      try {
        await adminService.deleteAdmin(adminId);
        setSnackbar({ open: true, message: 'Admin deleted successfully', severity: 'success' });
        fetchAdmins();
      } catch (error) {
        setSnackbar({ open: true, message: error.message, severity: 'error' });
      }
    }
  };

  const handleSaveAdmin = async (adminDataRaw) => {
    try {
      // transform string super_admin back to boolean
      const adminData = {
        ...adminDataRaw,
        super_admin: adminDataRaw.super_admin === 'true'
      };
      
      // if editing and password is empty, remove it so it doesn't get updated to blank
      if (adminDialogMode === 'edit' && !adminData.password) {
        delete adminData.password;
      }

      if (adminDialogMode === 'create') {
        await adminService.createAdmin(adminData);
        setSnackbar({ open: true, message: 'Admin created successfully', severity: 'success' });
      } else {
        await adminService.updateAdmin(currentAdmin.admin_id, adminData);
        setSnackbar({ open: true, message: 'Admin updated successfully', severity: 'success' });
        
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
    { field: 'profile_full_name', headerName: 'Full Name', width: 200,
      renderCell: (params) => params.row.profile?.full_name || ''
    },
    { field: 'rfid_cards', headerName: 'RFID Cards', width: 250,
      renderCell: (params) => (
        <Box>
          {params.value && params.value.map((card, index) => (
            <Chip key={index} label={card} size="small" sx={{ mr: 0.5 }} />
          ))}
        </Box>
      )
    },
    { field: 'membership_plan', headerName: 'Membership', width: 150,
      renderCell: (params) => {
        const hasPlan = params.value?.status === 'yes';
        return (
          <Chip 
            label={hasPlan ? 'Active' : 'None'} 
            color={hasPlan ? 'primary' : 'default'} 
            size="small" 
          />
        );
      }
    },
    { field: 'actions', headerName: 'Actions', width: 150,
      renderCell: (params) => (
        <Box>
          <IconButton size="small" onClick={() => handleOpenView('user', params.row)} title="View details" color="info">
            <VisibilityIcon />
          </IconButton>
          <IconButton size="small" onClick={() => handleEditUser(params.row)} title="Edit user">
            <EditIcon />
          </IconButton>
          <IconButton size="small" onClick={() => handleDeleteUser(params.row.user_id)} title="Delete user" color="error">
            <DeleteIcon />
          </IconButton>
        </Box>
      )
    }
  ];

  const adminColumns = [
    { field: 'profile_full_name', headerName: 'Full Name', width: 250,
      renderCell: (params) => params.row.profile?.full_name || ''
    },
    { field: 'super_admin', headerName: 'Super Admin', width: 150,
      renderCell: (params) => (
        <Chip 
          label={params.value ? 'Yes' : 'No'} 
          color={params.value ? 'secondary' : 'default'} 
          size="small" 
        />
      )
    },
    { field: 'actions', headerName: 'Actions', width: 150,
      renderCell: (params) => (
        <Box>
          <IconButton size="small" onClick={() => handleOpenView('admin', params.row)} title="View details" color="info">
            <VisibilityIcon />
          </IconButton>
          <IconButton size="small" onClick={() => handleEditAdmin(params.row)} title="Edit admin">
            <EditIcon />
          </IconButton>
          <IconButton 
            size="small" 
            onClick={() => handleDeleteAdmin(params.row.admin_id)} 
            title="Delete admin" 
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
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        User Management
      </Typography>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange}>
          <Tab label="Users" />
          {adminUser?.super_admin && (
            <Tab label="Admins" />
          )}
        </Tabs>
      </Box>

      {/* USERS TAB */}
      {tabValue === 0 && (
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6">Users</Typography>
              <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreateUser}>
                Add User
              </Button>
            </Box>

            <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
              <Box sx={{ width: 300 }}>
                <TextField 
                  label="Search Name, Email, Phone..." 
                  value={userSearchText} 
                  onChange={(e) => setUserSearchText(e.target.value)} 
                  fullWidth
                />
              </Box>
              <Box sx={{ width: 200 }}>
                <Select 
                  label="Membership" 
                  value={userFilterMembership} 
                  onChange={(e) => setUserFilterMembership(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Memberships' },
                    { value: 'active', label: 'Active' },
                    { value: 'none', label: 'None' }
                  ]}
                  fullWidth
                />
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
              />
            </Box>
          </CardContent>
        </Card>
      )}

      {/* ADMINS TAB */}
      {tabValue === 1 && adminUser?.super_admin && (
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6">Admins</Typography>
              <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreateAdmin}>
                Add Admin
              </Button>
            </Box>

            <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
              <Box sx={{ width: 300 }}>
                <TextField 
                  label="Search Name, Email, Username..." 
                  value={adminSearchText} 
                  onChange={(e) => setAdminSearchText(e.target.value)} 
                  fullWidth
                />
              </Box>
              <Box sx={{ width: 200 }}>
                <Select 
                  label="Super Admin Filter" 
                  value={adminFilterSuper} 
                  onChange={(e) => setAdminFilterSuper(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Admins' },
                    { value: 'true', label: 'Super Admin' },
                    { value: 'false', label: 'Regular Admin' }
                  ]}
                  fullWidth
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
              />
            </Box>
          </CardContent>
        </Card>
      )}

      {/* User Create/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={dialogMode === 'create' ? 'Create User' : 'Edit User'}
        maxWidth="md"
      >
        <UserForm user={currentUser} onSave={handleSaveUser} onCancel={() => setDialogOpen(false)} isEdit={dialogMode === 'edit'} />
      </Dialog>

      {/* Admin Create/Edit Dialog */}
      <Dialog
        open={adminDialogOpen}
        onClose={() => setAdminDialogOpen(false)}
        title={adminDialogMode === 'create' ? 'Create Admin' : 'Edit Admin'}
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
    <Dialog open={open} onClose={onClose} title={isUser ? 'User Details' : 'Admin Details'} maxWidth="sm">
      <Box sx={{ p: 2, minWidth: 400 }}>
        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', fontWeight: 'bold' }}>
          Account Info
        </Typography>
        <Typography><strong>ID:</strong> {isUser ? item.user_id : item.admin_id}</Typography>
        <Typography sx={{ mb: 2 }}><strong>Username:</strong> {item.user_name}</Typography>
        {!isUser && <Typography sx={{ mb: 2 }}><strong>Super Admin:</strong> {item.super_admin ? 'Yes' : 'No'}</Typography>}

        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', fontWeight: 'bold' }}>
          Profile
        </Typography>
        <Typography><strong>Full Name:</strong> {item.profile?.full_name}</Typography>
        <Typography><strong>Email:</strong> {item.profile?.email}</Typography>
        <Typography><strong>Phone:</strong> {item.profile?.phone}</Typography>
        <Typography><strong>Sex:</strong> {item.profile?.sex}</Typography>
        <Typography sx={{ mb: 2 }}><strong>Address:</strong> {item.profile?.address}</Typography>
        
        {isUser && (
          <>
            <Typography variant="subtitle2" sx={{ mb: 1, mt: 2, color: 'text.secondary', fontWeight: 'bold' }}>
              Membership & Cards
            </Typography>
            <Typography><strong>Membership Status:</strong> {item.membership_plan?.status === 'yes' ? 'Active' : 'None'}</Typography>
            <Typography><strong>RFID Cards:</strong> {item.rfid_cards?.join(', ') || 'No cards'}</Typography>
          </>
        )}
      </Box>
      <CardActions sx={{ mt: 2, justifyContent: 'flex-end' }}>
        <Button onClick={onClose} variant="contained">Close</Button>
      </CardActions>
    </Dialog>
  );
}

// User Form Component
function UserForm({ user, onSave, onCancel, isEdit }) {
  const [formData, setFormData] = useState(user || {});

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Account
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Username (optional)"
            value={formData.user_name || ''}
            onChange={(e) => handleChange('user_name', e.target.value)}
            fullWidth
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label={isEdit ? "Password (leave blank to keep)" : "Password"}
            type="password"
            value={formData.password || ''}
            onChange={(e) => handleChange('password', e.target.value)}
            fullWidth
            required={!isEdit}
          />
        </Grid>
      </Grid>
      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Profile
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Full Name"
            value={formData.profile?.full_name || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, full_name: e.target.value })}
            fullWidth
            required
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
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Phone"
            value={formData.profile?.phone || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, phone: e.target.value })}
            fullWidth
            required
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <Select
            label="Sex"
            value={formData.profile?.sex || 'male'}
            onChange={(e) => handleChange('profile', { ...formData.profile, sex: e.target.value })}
            options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]}
            fullWidth
          />
        </Grid>
        <Grid item xs={12}>
          <TextField
            label="Address"
            value={formData.profile?.address || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, address: e.target.value })}
            fullWidth
            multiline
            rows={2}
          />
        </Grid>
      </Grid>

      <CardActions sx={{ mt: 3, justifyContent: 'flex-end' }}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="contained" color="primary">
          {user?.user_id ? 'Update' : 'Create'}
        </Button>
      </CardActions>
    </Box>
  );
}

// Admin Form Component
function AdminForm({ admin, onSave, onCancel, isEdit }) {
  const [formData, setFormData] = useState(admin || {});

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2 }}>
      
      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Account
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <TextField
            label="Username"
            value={formData.user_name || ''}
            onChange={(e) => handleChange('user_name', e.target.value)}
            fullWidth
            required
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <TextField
            label={isEdit ? "Password (leave blank to keep)" : "Password"}
            type="password"
            value={formData.password || ''}
            onChange={(e) => handleChange('password', e.target.value)}
            fullWidth
            required={!isEdit}
          />
        </Grid>
        <Grid item xs={12} sm={4}>
          <Select
            label="Super Admin"
            value={formData.super_admin || 'false'}
            onChange={(e) => handleChange('super_admin', e.target.value)}
            options={[
              { value: 'false', label: 'No' },
              { value: 'true', label: 'Yes' }
            ]}
            fullWidth
          />
        </Grid>
      </Grid>

      <Typography variant="subtitle2" sx={{ mb: 2, color: 'text.secondary', fontWeight: 'bold' }}>
        Profile
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Full Name"
            value={formData.profile?.full_name || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, full_name: e.target.value })}
            fullWidth
            required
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
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            label="Phone"
            value={formData.profile?.phone || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, phone: e.target.value })}
            fullWidth
            required
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <Select
            label="Sex"
            value={formData.profile?.sex || 'male'}
            onChange={(e) => handleChange('profile', { ...formData.profile, sex: e.target.value })}
            options={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' }
            ]}
            fullWidth
          />
        </Grid>
        <Grid item xs={12}>
          <TextField
            label="Address"
            value={formData.profile?.address || ''}
            onChange={(e) => handleChange('profile', { ...formData.profile, address: e.target.value })}
            fullWidth
            multiline
            rows={2}
          />
        </Grid>
      </Grid>

      <CardActions sx={{ mt: 3, justifyContent: 'flex-end' }}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="contained" color="primary">
          {isEdit ? 'Update' : 'Create'}
        </Button>
      </CardActions>
    </Box>
  );
}
