import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Stack,
  CircularProgress,
  Divider,
  Chip,
  Button,
  Select,
  MenuItem,
  FormControl
} from '@mui/material';
import {
  Users,
  IdentificationCard,
  Car,
  CreditCard,
  ArrowRight,
  Clock,
  MapPin,
  Buildings,
  CurrencyCircleDollar,
  ChartPieSlice,
  TrendUp
} from '@phosphor-icons/react';
import adminService from '../../services/adminService';
import { getAllSessions } from '../../services/api/sessionService';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [recentSessions, setRecentSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [revenuePeriod, setRevenuePeriod] = useState('today');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [statsRes, sessionsRes] = await Promise.all([
        adminService.getDashboardStats(),
        getAllSessions({ limit: 5, sort_by: 'created_at', sort_order: 'desc' })
      ]);
      setStats(statsRes.data);
      setRecentSessions(sessionsRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress size={40} thickness={4} sx={{ color: 'primary.main' }} />
      </Box>
    );
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const StatCard = ({ title, value, icon: Icon, color, subtitle }) => (
    <Card sx={{ height: '100%', boxShadow: '0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)', borderRadius: 4 }}>
      <CardContent sx={{ p: 3 }}>
        <Stack direction="row" spacing={3} alignItems="center">
          <Box sx={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: `${color}.main`,
            backgroundColor: `${color}.lighter`,
          }}>
            <Icon size={32} weight="duotone" />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 700, opacity: 0.7 }}>
              {title}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {value}
            </Typography>
            {subtitle && (
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                {subtitle}
              </Typography>
            )}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );

  return (
    <Box sx={{ p: { xs: 3, md: 5 }, backgroundColor: '#FAFBFC', minHeight: '100%' }}>
      <Box sx={{ mb: 5 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, color: 'var(--color-grey-800)', mb: 1 }}>
          Xin chào, Quản trị viên 👋
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          Hệ thống đang hoạt động ổn định. Dưới đây là tóm tắt tình hình bãi đỗ xe.
        </Typography>
      </Box>

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Tổng người dùng"
            value={stats?.users?.total || 0}
            icon={Users}
            color="primary"
            subtitle={`${stats?.users?.activeMembers || 0} hội viên đang hoạt động`}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Phiên đỗ xe"
            value={stats?.sessions?.active || 0}
            icon={Car}
            color="info"
            subtitle="Số xe hiện đang trong bãi"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Thẻ RFID"
            value={stats?.cards?.total || 0}
            icon={IdentificationCard}
            color="warning"
            subtitle={`${stats?.cards?.membership || 0} thành viên, ${stats?.cards?.guest || 0} thẻ khách`}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Khu vực đỗ xe"
            value={stats?.lots?.length || 0}
            icon={Buildings}
            color="secondary"
            subtitle="Tổng số bãi đang quản lý"
          />
        </Grid>

        {/* Revenue Section */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%', borderRadius: 4, boxShadow: '0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)' }}>
            <Box sx={{ p: 3, borderBottom: '1px solid', borderColor: 'grey.100', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Phân tích doanh thu</Typography>
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <Select
                  value={revenuePeriod}
                  onChange={(e) => setRevenuePeriod(e.target.value)}
                  sx={{ borderRadius: 2, fontWeight: 600 }}
                >
                  <MenuItem value="today">Hôm nay</MenuItem>
                  <MenuItem value="week">Tuần này</MenuItem>
                  <MenuItem value="month">Tháng này</MenuItem>
                  <MenuItem value="year">Năm nay</MenuItem>
                  <MenuItem value="allTime">Toàn thời gian</MenuItem>
                </Select>
              </FormControl>
            </Box>
            <CardContent sx={{ p: 3 }}>
              <Stack spacing={4}>
                <Box>
                  <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 700 }}>Tổng doanh thu</Typography>
                  <Typography variant="h3" sx={{ fontWeight: 800, color: 'success.main' }}>
                    {formatCurrency(stats?.revenue?.[revenuePeriod]?.total)}
                  </Typography>
                </Box>
                
                <Divider />
                
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'primary.lighter' }}>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1, color: 'primary.main' }}>
                        <IdentificationCard size={20} weight="duotone" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Hội viên</Typography>
                      </Stack>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        {formatCurrency(stats?.revenue?.[revenuePeriod]?.membership)}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={6}>
                    <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'warning.lighter' }}>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1, color: 'warning.main' }}>
                        <Car size={20} weight="duotone" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Khách vãng lai</Typography>
                      </Stack>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        {formatCurrency(stats?.revenue?.[revenuePeriod]?.parking)}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card sx={{
            height: '100%',
            borderRadius: 4,
            boxShadow: '0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)'
          }}>
            <Box sx={{ p: 3, borderBottom: '1px solid', borderColor: 'grey.100', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Hoạt động gần đây</Typography>
              <Chip label="Live" color="error" size="small" variant="outlined" sx={{ fontWeight: 700 }} />
            </Box>
            <CardContent sx={{ p: 0 }}>
              <Box sx={{ minHeight: 400 }}>
                {recentSessions.length === 0 ? (
                  <Box sx={{ p: 5, textAlign: 'center', opacity: 0.5 }}>
                    <Car size={64} style={{ marginBottom: 16 }} />
                    <Typography>Chưa có hoạt động nào trong hôm nay</Typography>
                  </Box>
                ) : (
                  <Box>
                    {recentSessions.map((session, idx) => (
                      <Box key={session.session_id} sx={{
                        p: 2,
                        px: 3,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(249, 250, 251, 0.5)',
                        borderBottom: idx === recentSessions.length - 1 ? 'none' : '1px solid',
                        borderColor: 'grey.100'
                      }}>
                        <Stack direction="row" spacing={2} alignItems="center">
                          <Box sx={{
                            p: 1.5,
                            borderRadius: '12px',
                            backgroundColor: session.status === 'ongoing' ? 'success.lighter' : 'grey.200',
                            color: session.status === 'ongoing' ? 'success.main' : 'grey.600'
                          }}>
                            <Car size={24} weight="duotone" />
                          </Box>
                          <Box>
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              Xe: {session.rfid_card || 'Khách'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Clock size={12} /> {new Date(session.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                              <span>•</span>
                              <MapPin size={12} /> {session.lot_id}
                            </Typography>
                          </Box>
                        </Stack>
                        <Chip
                          label={session.status === 'ongoing' ? 'Đang đỗ' : 'Đã kết thúc'}
                          size="small"
                          color={session.status === 'ongoing' ? 'success' : 'default'}
                          variant="soft"
                        />
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Stack spacing={3}>
            <Card sx={{ borderRadius: 4, boxShadow: '0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)' }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 700 }}>Tình trạng bãi đỗ</Typography>
                <Stack spacing={2}>
                  {stats?.lots?.map(lot => (
                    <Box key={lot.lot_id}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                        <Typography variant="subtitle2">{lot.lotName || lot.lot_id}</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>{lot.ongoing_count}/{lot.capacity}</Typography>
                      </Box>
                      <Box sx={{
                        height: 8,
                        width: '100%',
                        backgroundColor: 'grey.200',
                        borderRadius: 4,
                        overflow: 'hidden'
                      }}>
                        <Box sx={{
                          height: '100%',
                          width: `${Math.min(lot.occupancyRate || 0, 100)}%`,
                          backgroundColor: (lot.occupancyRate || 0) > 90 ? 'error.main' : (lot.occupancyRate || 0) > 70 ? 'warning.main' : 'primary.main',
                          transition: 'width 0.5s ease'
                        }} />
                      </Box>
                    </Box>
                  ))}
                  {(!stats?.lots || stats.lots.length === 0) && (
                    <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>Chưa có dữ liệu bãi đỗ</Typography>
                  )}
                </Stack>
              </CardContent>
            </Card>

            {/* Spacer if needed, or just leave it empty */}
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
}
