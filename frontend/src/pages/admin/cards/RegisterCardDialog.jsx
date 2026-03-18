import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Stepper, Step, StepLabel, Box, Typography,
  RadioGroup, FormControlLabel, Radio, Select, MenuItem,
  FormControl, InputLabel, Stack, Alert, CircularProgress,
  Chip, Paper, Table, TableHead, TableRow, TableCell, TableBody,
  TextField, InputAdornment, ListItemText,
} from '@mui/material';
import {
  Scan, User, Buildings, IdentificationBadge,
  CheckCircle, MagnifyingGlass, X,
} from '@phosphor-icons/react';
import { listUsers, grantMembership } from '../../../services/api/userService';
import { getAllMemberships } from '../../../services/api/membershipService';
import { getAllLots } from '../../../services/api/lotService';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const STEPS = ['Quét thẻ RFID', 'Cấu hình thẻ', 'Xác nhận'];

// ─── User Picker Popup ────────────────────────────────────────────────────────
function UserPickerDialog({ open, onClose, onSelect }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    listUsers()
      .then((data) => setUsers(Array.isArray(data) ? data : (data.data || [])))
      .catch(console.error)
      .finally(() => setLoading(false));
    setSearch('');
  }, [open]);

  const filtered = users.filter((u) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (u.profile?.full_name || '').toLowerCase().includes(q) ||
      String(u.profile?.phone || '').includes(q) ||
      (u.profile?.email || '').toLowerCase().includes(q) ||
      (u.user_id || '').toLowerCase().includes(q)
    );
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
        <User size={22} weight="fill" />
        Chọn người dùng
      </DialogTitle>
      <DialogContent sx={{ p: 0 }}>
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Tìm theo tên, SĐT, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <MagnifyingGlass size={18} />
                </InputAdornment>
              ),
            }}
          />
        </Box>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <Box sx={{ maxHeight: 360, overflow: 'auto' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow sx={{ '& th': { fontWeight: 600, backgroundColor: 'grey.50' } }}>
                  <TableCell>Họ tên</TableCell>
                  <TableCell>SĐT</TableCell>
                  <TableCell>Email</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} sx={{ textAlign: 'center', color: 'text.secondary', py: 3 }}>
                      Không tìm thấy người dùng
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((u) => (
                    <TableRow
                      key={u.user_id}
                      hover
                      onClick={() => onSelect(u)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell>
                        <ListItemText
                          primary={u.profile?.full_name || u.user_name || u.user_id}
                          secondary={`ID: ${u.user_id}`}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </TableCell>
                      <TableCell>{u.profile?.phone || '—'}</TableCell>
                      <TableCell>{u.profile?.email || '—'}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">Đóng</Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Main RegisterCardDialog ──────────────────────────────────────────────────
export default function RegisterCardDialog({ open, onClose, onSuccess }) {
  const rfidRef = useRef(null);
  const [activeStep, setActiveStep] = useState(0);

  // Step 1 — RFID scan
  const [rfid, setRfid] = useState('');
  const [scanning, setScanning] = useState(false);

  // Step 2 — config
  const [lots, setLots] = useState([]);
  const [selectedLot, setSelectedLot] = useState('');
  const [cardType, setCardType] = useState('membership');
  const [memberships, setMemberships] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [userPickerOpen, setUserPickerOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset on open
  useEffect(() => {
    if (open) {
      setActiveStep(0);
      setRfid('');
      setScanning(false);
      setSelectedLot('');
      setCardType('membership');
      setSelectedPlan('');
      setSelectedUser(null);
      setStartDate(new Date().toISOString().split('T')[0]);
      setError('');
    }
  }, [open]);

  // Focus hidden input when on step 0
  useEffect(() => {
    if (open && activeStep === 0) {
      setScanning(false);
      setTimeout(() => rfidRef.current?.focus(), 200);
    }
  }, [open, activeStep]);

  // Load lots + memberships when on step 2
  useEffect(() => {
    if (open && activeStep === 1) {
      Promise.all([
        getAllLots({ limit: 100 }).then((r) => setLots(r.data || r.lots || [])),
        getAllMemberships().then((r) => setMemberships(r.data || r || [])),
      ]).catch((e) => setError(`Lỗi tải dữ liệu: ${e.message}`));
    }
  }, [open, activeStep]);

  // ── RFID capture: read-only, only populated via scanner (keyboard wedge) ──
  const handleRfidKeyDown = (e) => {
    if (e.key === 'Enter' && rfid.trim()) {
      goToStep2();
    }
  };

  const handleRfidChange = (e) => {
    // Only allow characters coming from keyboard (RFID scanner sends chars rapidly)
    setRfid(e.target.value);
    setError('');
  };

  function goToStep2() {
    if (!rfid.trim()) {
      setError('Vui lòng quét thẻ RFID từ đầu đọc thẻ trước khi tiếp tục');
      return;
    }
    setError('');
    setActiveStep(1);
  }

  function goToStep3() {
    if (!selectedLot) { setError('Vui lòng chọn bãi đỗ xe'); return; }
    if (cardType === 'membership') {
      if (!selectedPlan) { setError('Vui lòng chọn gói membership'); return; }
      if (!selectedUser) { setError('Vui lòng chọn người dùng'); return; }
    }
    setError('');
    setActiveStep(2);
  }

  async function handleConfirm() {
    setLoading(true);
    setError('');
    try {
      const body = {
        rfid: rfid.trim(),
        card_type: cardType,
        lot_id: selectedLot,
      };

      if (cardType === 'membership') {
        body.user_id = selectedUser.user_id;
        body.plan = selectedPlan;
        body.start_date = startDate;
      } else {
        body.description = `Thẻ khách - ${lots.find(l => l.lot_id === selectedLot)?.lotName || selectedLot}`;
      }

      const res = await fetch(`${API_BASE}/api/cards/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);

      onSuccess();
    } catch (err) {
      setError(`Lỗi: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  const lotName = lots.find(l => l.lot_id === selectedLot)?.lotName || selectedLot;
  const planName = memberships.find(m => (m.membership_id || m._id) === selectedPlan)?.name || '';

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600, pb: 1 }}>Đăng ký thẻ RFID mới</DialogTitle>
        <DialogContent>
          <Stepper activeStep={activeStep} sx={{ mb: 3, mt: 1 }}>
            {STEPS.map((label) => (
              <Step key={label}><StepLabel>{label}</StepLabel></Step>
            ))}
          </Stepper>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {/* ── Step 1: Scan RFID ── */}
          {activeStep === 0 && (
            <Box sx={{ textAlign: 'center', py: 4, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Box
                sx={{
                  width: 120, height: 120, borderRadius: '50%', mb: 3,
                  backgroundColor: rfid ? 'success.lighter' : 'grey.100',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '3px solid', borderColor: rfid ? 'success.main' : 'grey.300',
                  transition: 'all 0.3s ease-in-out',
                  boxShadow: rfid ? '0 0 20px rgba(0, 167, 111, 0.2)' : 'none'
                }}
              >
                {rfid
                  ? <CheckCircle size={56} weight="fill" color="#00a76f" />
                  : <Scan size={56} weight="thin" color="#637381" />}
              </Box>

              <Typography variant="h6" sx={{ mb: rfid ? 3 : 1, fontWeight: 600 }}>
                {rfid ? 'Thẻ đã được nhận dạng thành công!' : 'Đưa thẻ vào đầu đọc RFID'}
              </Typography>

              {rfid ? (
                <Stack spacing={2} alignItems="center">
                  <Paper 
                    elevation={0}
                    sx={{ 
                      p: 2, 
                      minWidth: 280, 
                      backgroundColor: 'grey.50',
                      border: '2px dashed',
                      borderColor: 'success.main',
                      borderRadius: 2
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1, fontWeight: 600 }}>
                      Mã thẻ (RFID ID)
                    </Typography>
                    <Typography variant="h5" fontFamily="monospace" fontWeight={700} sx={{ mt: 0.5, letterSpacing: 2, color: 'text.primary' }}>
                      {rfid}
                    </Typography>
                  </Paper>
                  
                  <Button
                    variant="outlined"
                    color="inherit"
                    startIcon={<Scan size={18} />}
                    onClick={() => { setRfid(''); rfidRef.current?.focus(); }}
                    sx={{ borderRadius: 2, textTransform: 'none', px: 3, borderColor: 'grey.400' }}
                  >
                    Quét lại thẻ khác
                  </Button>
                </Stack>
              ) : (
                <Stack spacing={3} alignItems="center">
                  <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 320 }}>
                     Hệ thống tự động đọc mã thẻ từ thiết bị quét. Vui lòng đảm bảo con trỏ chuột đang ở vùng này.
                  </Typography>
                  
                  <Button
                    variant="outlined"
                    startIcon={<Scan size={20} />}
                    onClick={() => rfidRef.current?.focus()}
                    sx={{ 
                      borderRadius: 2, 
                      textTransform: 'none', 
                      borderStyle: 'dashed',
                      borderWidth: 2,
                      px: 4, py: 1.5,
                      color: 'text.secondary',
                      borderColor: 'grey.400',
                      '&:hover': {
                        borderColor: 'primary.main',
                        backgroundColor: 'primary.lighter',
                        color: 'primary.main'
                      }
                    }}
                  >
                    Nhấn vào đây để kích hoạt đầu đọc
                  </Button>
                </Stack>
              )}

              {/* Hidden input that captures RFID scanner keystrokes */}
              <input
                ref={rfidRef}
                value={rfid}
                onChange={handleRfidChange}
                onKeyDown={handleRfidKeyDown}
                style={{
                  position: 'absolute',
                  opacity: 0,
                  width: 1,
                  height: 1,
                  pointerEvents: 'none',
                }}
                tabIndex={-1}
                aria-hidden="true"
              />
            </Box>
          )}

          {/* ── Step 2: Config ── */}
          {activeStep === 1 && (
            <Stack spacing={2.5} sx={{ py: 1 }}>
              {/* RFID Preview */}
              <Box sx={{ p: 1.5, backgroundColor: 'grey.50', borderRadius: 1, border: '1px dashed', borderColor: 'grey.300', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <IdentificationBadge size={22} weight="fill" color="#637381" />
                <Box>
                  <Typography variant="caption" color="text.secondary">Mã thẻ RFID</Typography>
                  <Typography variant="subtitle1" fontFamily="monospace" fontWeight={700}>{rfid}</Typography>
                </Box>
              </Box>

              {/* Lot picker */}
              <FormControl fullWidth size="small" required>
                <InputLabel>Bãi đỗ xe</InputLabel>
                <Select
                  value={selectedLot}
                  label="Bãi đỗ xe"
                  onChange={(e) => setSelectedLot(e.target.value)}
                  startAdornment={<Buildings size={18} style={{ marginRight: 8, color: '#637381' }} />}
                >
                  {lots.length === 0
                    ? <MenuItem disabled>Không có bãi nào</MenuItem>
                    : lots.map((l) => (
                      <MenuItem key={l.lot_id} value={l.lot_id}>
                        {l.lotName} <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>({l.lot_id})</Typography>
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>

              {/* Card type */}
              <Box>
                <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>Loại thẻ</Typography>
                <RadioGroup row value={cardType} onChange={(e) => setCardType(e.target.value)}>
                  <FormControlLabel value="membership" control={<Radio size="small" />} label="Thẻ thành viên" />
                  <FormControlLabel value="guest" control={<Radio size="small" />} label="Thẻ khách" />
                </RadioGroup>
              </Box>

              {cardType === 'guest' && (
                <Alert severity="info" icon={<IdentificationBadge size={20} />}>
                  Thẻ khách sẽ được đăng ký vào bãi đã chọn và sẵn sàng sử dụng cho các phiên đỗ xe.
                </Alert>
              )}

              {cardType === 'membership' && (
                <>
                  {/* Membership plan */}
                  <FormControl fullWidth size="small" required>
                    <InputLabel>Gói Membership</InputLabel>
                    <Select
                      value={selectedPlan}
                      label="Gói Membership"
                      onChange={(e) => setSelectedPlan(e.target.value)}
                    >
                      {(Array.isArray(memberships) ? memberships : []).map((m) => (
                        <MenuItem key={m.membership_id || m._id} value={m.membership_id || m._id}>
                          {m.name} — {m.stat?.duration} tháng — {Number(m.stat?.price || 0).toLocaleString('vi-VN')}₫
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  {/* User picker */}
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>Người dùng</Typography>
                    {selectedUser ? (
                      <Paper variant="outlined" sx={{ p: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Stack direction="row" alignItems="center" spacing={1.5}>
                          <User size={24} weight="fill" color="#007867" />
                          <Box>
                            <Typography variant="subtitle2" fontWeight={600}>
                              {selectedUser.profile?.full_name || selectedUser.user_name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {selectedUser.user_id} • {selectedUser.profile?.phone || 'N/A'}
                            </Typography>
                          </Box>
                        </Stack>
                        <Button size="small" color="inherit" onClick={() => setSelectedUser(null)}>
                          <X size={16} />
                        </Button>
                      </Paper>
                    ) : (
                      <Button
                        variant="outlined"
                        startIcon={<User size={18} />}
                        onClick={() => setUserPickerOpen(true)}
                        fullWidth
                        sx={{ justifyContent: 'flex-start', textTransform: 'none', color: 'text.secondary', borderColor: 'grey.400' }}
                      >
                        Chọn người dùng từ danh sách...
                      </Button>
                    )}
                  </Box>

                  {/* Start date */}
                  <TextField
                    label="Ngày bắt đầu"
                    type="date"
                    size="small"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    required
                  />
                </>
              )}
            </Stack>
          )}

          {/* ── Step 3: Confirm ── */}
          {activeStep === 2 && (
            <Box sx={{ py: 1 }}>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                Xác nhận thông tin đăng ký thẻ
              </Typography>
              <Stack spacing={1}>
                {[
                  { label: 'Mã thẻ RFID', value: <Typography fontFamily="monospace" fontWeight={700}>{rfid}</Typography> },
                  { label: 'Loại thẻ', value: <Chip label={cardType === 'membership' ? 'Thẻ thành viên' : 'Thẻ khách'} color={cardType === 'membership' ? 'primary' : 'default'} size="small" /> },
                  { label: 'Bãi đỗ xe', value: lotName || selectedLot },
                  ...(cardType === 'membership' ? [
                    { label: 'Gói Membership', value: planName },
                    { label: 'Người dùng', value: selectedUser?.profile?.full_name || selectedUser?.user_name || '—' },
                    { label: 'Ngày bắt đầu', value: new Date(startDate).toLocaleDateString('vi-VN') },
                  ] : []),
                ].map(({ label, value }) => (
                  <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.75, borderBottom: '1px solid', borderColor: 'grey.100' }}>
                    <Typography variant="body2" color="text.secondary">{label}</Typography>
                    <Typography variant="body2" fontWeight={500}>{value}</Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">Hủy</Button>
          {activeStep === 0 && (
            <Button variant="contained" onClick={goToStep2} disabled={!rfid.trim()}>
              Tiếp tục
            </Button>
          )}
          {activeStep === 1 && (
            <>
              <Button onClick={() => setActiveStep(0)}>Quay lại</Button>
              <Button variant="contained" onClick={goToStep3}>Xem xác nhận</Button>
            </>
          )}
          {activeStep === 2 && (
            <>
              <Button onClick={() => setActiveStep(1)} disabled={loading}>Quay lại</Button>
              <Button
                variant="contained"
                onClick={handleConfirm}
                disabled={loading}
                startIcon={loading ? <CircularProgress size={16} /> : <CheckCircle size={18} />}
              >
                {loading ? 'Đang đăng ký...' : 'Xác nhận đăng ký'}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* User Picker popup */}
      <UserPickerDialog
        open={userPickerOpen}
        onClose={() => setUserPickerOpen(false)}
        onSelect={(u) => { setSelectedUser(u); setUserPickerOpen(false); }}
      />
    </>
  );
}
