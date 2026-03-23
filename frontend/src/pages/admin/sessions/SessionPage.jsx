import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Tabs, Tab, Select, MenuItem, FormControl,
  InputLabel, Stack, Paper,
} from '@mui/material';
import {
  Car, ClockCounterClockwise, ListChecks,
  CarSimple, SignIn, SignOut, WarningCircle,
} from '@phosphor-icons/react';
import ActiveSessionsPanel from './ActiveSessionsPanel';
import SessionHistoryPanel from './SessionHistoryPanel';
import { getAllLots } from '../../../services/api/lotService';
import { getAllSessions } from '../../../services/api/sessionService';

function StatCard({ icon: Icon, label, value, color, bgColor }) {
  return (
    <Paper
      elevation={0}
      sx={{
        flex: 1,
        minWidth: 160,
        p: 2,
        border: '1px solid',
        borderColor: 'grey.200',
        borderRadius: 2,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
      }}
    >
      <Box sx={{
        width: 48, height: 48, borderRadius: 2,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backgroundColor: bgColor || 'grey.100',
      }}>
        <Icon size={24} weight="duotone" style={{ color: color || '#637381' }} />
      </Box>
      <Box>
        <Typography variant="h5" fontWeight={700} sx={{ lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
      </Box>
    </Paper>
  );
}

export default function SessionPage({ selectedLotId = '', onSelectedLotChange }) {
  const [tab, setTab] = useState(0);
  const [lots, setLots] = useState([]);
  const [localSelectedLot, setLocalSelectedLot] = useState(selectedLotId);
  const [stats, setStats] = useState({ ongoing: 0, entryToday: 0, exitToday: 0, warnings: 0 });
  const selectedLot = onSelectedLotChange ? selectedLotId : localSelectedLot;
  const setSelectedLot = useCallback((nextLotId) => {
    if (onSelectedLotChange) {
      onSelectedLotChange(nextLotId);
      return;
    }
    setLocalSelectedLot(nextLotId);
  }, [onSelectedLotChange]);

  useEffect(() => {
    loadLots();
  }, []);

  useEffect(() => {
    if (lots.length === 0) {
      return;
    }

    const selectedLotExists = lots.some((lot) => lot.lot_id === selectedLot);
    if (selectedLot && selectedLotExists) {
      return;
    }

    setSelectedLot(lots[0].lot_id);
  }, [lots, selectedLot, setSelectedLot]);

  const loadStats = useCallback(async () => {
    if (!selectedLot) {
      setStats({ ongoing: 0, entryToday: 0, exitToday: 0, warnings: 0 });
      return;
    }
    try {
      // Fetch ongoing sessions for the selected lot
      const ongoingParams = { status: 'ongoing', limit: 1000, lot_id: selectedLot };
      const ongoingRes = await getAllSessions(ongoingParams);
      const allOngoing = ongoingRes.data || [];
      const ongoingCount = allOngoing.length;

      // Fetch completed today
      const completedParams = { status: 'complete', limit: 1000 };
      if (selectedLot) completedParams.lot_id = selectedLot;
      const completedRes = await getAllSessions(completedParams);
      const allCompleted = completedRes.data || [];

      // Calculate stats strictly for TODAY
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const entryTodayCount = 
        allOngoing.filter(s => new Date(s.startTime || s.start_time) >= startOfToday).length + 
        allCompleted.filter(s => new Date(s.startTime || s.start_time) >= startOfToday).length;

      const exitTodayCount = 
        allCompleted.filter(s => s.endTime || s.end_time ? new Date(s.endTime || s.end_time) >= startOfToday : false).length;

      // Count warnings from ongoing (membership expired)
      const warningCount = allOngoing.filter((s) => {
        if (!s.user?.membership_plan?.end_date) return false;
        return new Date(s.user.membership_plan.end_date) < new Date();
      }).length;

      setStats({
        ongoing: ongoingCount,
        entryToday: entryTodayCount,
        exitToday: exitTodayCount,
        warnings: warningCount,
      });
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  }, [selectedLot]);

  useEffect(() => {
    if (!selectedLot) {
      setStats({ ongoing: 0, entryToday: 0, exitToday: 0, warnings: 0 });
      return;
    }

    loadStats();
    const interval = setInterval(loadStats, 30000);
    const handleSessionCreated = (event) => {
      const createdLotId = event.detail?.lotId;
      if (createdLotId && createdLotId !== selectedLot) {
        setSelectedLot(createdLotId);
        return;
      }
      loadStats();
    };
    window.addEventListener('session-created', handleSessionCreated);
    return () => {
      clearInterval(interval);
      window.removeEventListener('session-created', handleSessionCreated);
    };
  }, [loadStats, selectedLot, setSelectedLot]);

  async function loadLots() {
    try {
      const res = await getAllLots({ limit: 50, status: 'active' });
      const list = res.data || [];
      setLots(list);
    } catch (err) {
      console.error('Failed to load lots:', err);
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <Box sx={{
        px: 3, py: 2, borderBottom: '1px solid', borderColor: 'grey.300',
        backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 2,
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          <Car size={28} weight="fill" />
          <Typography variant="h5" fontWeight={700} fontFamily="var(--font-primary)">
            Quản lý Phiên đỗ xe
          </Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel>Bãi đỗ xe</InputLabel>
          <Select value={selectedLot} label="Bãi đỗ xe" onChange={(e) => setSelectedLot(e.target.value)}>
            {lots.map((lot) => (
              <MenuItem key={lot.lot_id} value={lot.lot_id}>{lot.lotName}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {/* Summary Stats */}
      <Box sx={{ px: 3, py: 2, backgroundColor: '#FAFBFC' }}>
        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }}>
          <StatCard
            icon={CarSimple}
            label="Đang đỗ"
            value={stats.ongoing}
            color="#1976D2"
            bgColor="#E3F2FD"
          />
          <StatCard
            icon={SignIn}
            label="Tổng xe đã vào"
            value={stats.entryToday}
            color="#2E7D32"
            bgColor="#E8F5E9"
          />
          <StatCard
            icon={SignOut}
            label="Xe đã ra"
            value={stats.exitToday}
            color="#ED6C02"
            bgColor="#FFF3E0"
          />
          <StatCard
            icon={WarningCircle}
            label="Cảnh báo"
            value={stats.warnings}
            color={stats.warnings > 0 ? '#D32F2F' : '#9E9E9E'}
            bgColor={stats.warnings > 0 ? '#FFEBEE' : '#F5F5F5'}
          />
        </Stack>
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', backgroundColor: '#fff' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab
            icon={<ListChecks size={18} />}
            iconPosition="start"
            label="Phiên đang hoạt động"
            sx={{ textTransform: 'none' }}
          />
          <Tab
            icon={<ClockCounterClockwise size={18} />}
            iconPosition="start"
            label="Lịch sử phiên"
            sx={{ textTransform: 'none' }}
          />
        </Tabs>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        {tab === 0 && (
          <ActiveSessionsPanel lotId={selectedLot} onSessionChange={loadStats} />
        )}
        {tab === 1 && (
          <SessionHistoryPanel lotId={selectedLot} />
        )}
      </Box>
    </Box>
  );
}
