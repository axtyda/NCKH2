import React, { useCallback, useEffect, useState } from 'react';
import {
  StyleSheet, View, ScrollView, TouchableOpacity,
  ActivityIndicator, StatusBar, Image, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useAuth } from '@/hooks/useAuth';
import {
  getLots, loadCachedLots,
  getUserSessions, loadCachedSessions,
  type Lot, type MobileSessionSummary,
} from '@/api/parking';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(date: string): string {
  const diff = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (diff < 1) return 'Just now';
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [lots, setLots] = useState<Lot[]>([]);
  const [recentSession, setRecentSession] = useState<MobileSessionSummary | null>(null);
  const [activeSession, setActiveSession] = useState<MobileSessionSummary | null>(null);
  const [loadingLots, setLoadingLots] = useState(true);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingActiveSession, setLoadingActiveSession] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const membershipPlan = (user?.membership_plan as any) ?? null;
  const now = new Date();
  const membershipEnd = membershipPlan?.end_date ? new Date(membershipPlan.end_date) : null;
  const hasMembership = membershipPlan?.status === 'yes' && (!membershipEnd || membershipEnd >= now);
  const daysLeft = membershipEnd
    ? Math.max(0, Math.ceil((membershipEnd.getTime() - now.getTime()) / 86400000))
    : null;

  const firstName = user?.profile?.full_name?.split(' ')[0] ?? user?.profile?.email?.split('@')[0] ?? 'there';
  const uid = user?.user_id ?? 'anon';

  const fetchLots = useCallback(async (mode: 'initial' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoadingLots(true);
    if (mode === 'initial') {
      const cached = await loadCachedLots();
      if (cached?.data) setLots((cached.data as Lot[]).slice(0, 3));
    }
    try {
      const data = await getLots();
      setLots(data.slice(0, 3));
    } catch {
      // silent
    } finally {
      if (mode === 'initial') setLoadingLots(false);
    }
  }, []);

  const fetchRecentSession = useCallback(async (mode: 'initial' | 'silent' = 'initial') => {
    if (!hasMembership) {
      setRecentSession(null);
      if (mode === 'initial') setLoadingSessions(false);
      return;
    }
    if (mode === 'initial') setLoadingSessions(true);
    if (mode === 'initial') {
      const cached = await loadCachedSessions();
      if (cached?.data?.data?.[0]) setRecentSession(cached.data.data[0]);
    }
    try {
      const res = await getUserSessions({ status: 'complete', limit: 1 });
      setRecentSession(res.data?.[0] ?? null);
    } catch {
      // silent
    } finally {
      if (mode === 'initial') setLoadingSessions(false);
    }
  }, [hasMembership]);

  const fetchActiveSession = useCallback(async (mode: 'initial' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoadingActiveSession(true);
    try {
      const res = await getUserSessions({ status: 'ongoing', limit: 1 });
      setActiveSession(res.data?.[0] ?? null);
    } catch {
      // silent
    } finally {
      if (mode === 'initial') setLoadingActiveSession(false);
    }
  }, []);

  useEffect(() => {
    fetchLots('initial');
  }, [fetchLots]);

  useEffect(() => {
    fetchRecentSession('initial');
  }, [fetchRecentSession]);

  useEffect(() => {
    fetchActiveSession('initial');
  }, [fetchActiveSession]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchLots('silent');
      fetchRecentSession('silent');
      fetchActiveSession('silent');
    }, 30000);
    return () => clearInterval(intervalId);
  }, [fetchLots, fetchRecentSession, fetchActiveSession]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([fetchLots('silent'), fetchRecentSession('silent'), fetchActiveSession('silent')]);
    } finally {
      setRefreshing(false);
    }
  }, [fetchLots, fetchRecentSession, fetchActiveSession]);

  const availabilityColor = (lot: Lot) => {
    const ratio = lot.capacity > 0 ? lot.ongoing_count / lot.capacity : 0;
    if (ratio >= 1) return '#EF4444';
    if (ratio >= 0.85) return '#F59E0B';
    return '#10B981';
  };

  const availabilityLabel = (lot: Lot) => {
    const free = lot.capacity - lot.ongoing_count;
    if (free <= 0) return 'Full';
    return `${free} free`;
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      {/* ─── Hero Header ─── */}
      <View style={styles.hero}>
        <View>
          <ThemedText style={styles.greeting}>{getGreeting()},</ThemedText>
          <ThemedText style={styles.heroName}>{firstName} 👋</ThemedText>
        </View>
        <View style={styles.heroActions}>
          <TouchableOpacity onPress={() => router.push('/settings/profile')}>
            <Image
              source={{ uri: `https://robohash.org/${uid}?set=set4&size=80x80` }}
              style={styles.avatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#3B82F6"
            colors={['#3B82F6']}
          />
        }>

        {/* ─── Current Active Session / Membership Fallback ─── */}
        {loadingActiveSession ? (
          <ActivityIndicator color="#3B82F6" style={{ marginVertical: 8 }} />
        ) : activeSession ? (
          <View style={styles.activeSessionCard}>
            <View style={styles.membershipCardLeft}>
              <View style={styles.activeSessionBadge}>
                <IconSymbol name="clock.fill" size={14} color="#22C55E" />
                <ThemedText style={styles.activeSessionBadgeText}>LIVE SESSION</ThemedText>
              </View>
              <ThemedText style={styles.membershipTitle}>Current Active Session</ThemedText>
              <ThemedText style={styles.membershipSub}>
                {activeSession.lotName ?? 'Parking lot'} • Started {timeAgo(activeSession.startTime)}
              </ThemedText>
            </View>
            <TouchableOpacity
              style={styles.membershipBtn}
              onPress={() => router.push(`/parking/${activeSession.lotId}` as any)}>
              <ThemedText style={styles.membershipBtnText}>Open</ThemedText>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.membershipCard, !hasMembership && styles.membershipCardNone]}>
            <View style={styles.membershipCardLeft}>
              <View style={styles.membershipBadge}>
                <IconSymbol name="star.fill" size={14} color={hasMembership ? '#F59E0B' : '#475569'} />
                <ThemedText style={styles.membershipBadgeText}>
                  {hasMembership ? 'MEMBER' : 'NO MEMBERSHIP'}
                </ThemedText>
              </View>
              <ThemedText style={styles.membershipTitle}>
                {hasMembership ? 'Membership Active' : 'Get Premium Access'}
              </ThemedText>
              <ThemedText style={styles.membershipSub}>
                {hasMembership
                  ? daysLeft !== null ? `${daysLeft} days remaining` : 'Valid membership'
                  : 'Unlock History & member benefits'}
              </ThemedText>
            </View>
            <TouchableOpacity
              style={[styles.membershipBtn, !hasMembership && styles.membershipBtnCTA]}
              onPress={() => router.push('/membership/overview')}>
              <ThemedText style={[styles.membershipBtnText, !hasMembership && styles.membershipBtnCTAText]}>
                {hasMembership ? 'View' : 'Explore Plans'}
              </ThemedText>
            </TouchableOpacity>
          </View>
        )}

        {/* ─── Quick Actions ─── */}
        <ThemedText style={styles.sectionTitle}>Quick Actions</ThemedText>
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.qaBtn} onPress={() => router.push('/(tabs)/explore')}>
            <View style={[styles.qaIcon, { backgroundColor: '#EFF6FF' }]}>
              <IconSymbol name="magnifyingglass" size={22} color="#3B82F6" />
            </View>
            <ThemedText style={styles.qaLabel}>Find Parking</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.qaBtn, !hasMembership && styles.qaBtnDisabled]}
            onPress={() => hasMembership && router.push('/(tabs)/history')}>
            <View style={[styles.qaIcon, { backgroundColor: hasMembership ? '#F0FDF4' : '#F8FAFC' }]}>
              <IconSymbol name="clock.fill" size={22} color={hasMembership ? '#10B981' : '#CBD5E1'} />
            </View>
            <ThemedText style={[styles.qaLabel, !hasMembership && styles.qaLabelDisabled]}>
              My Sessions
            </ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.qaBtn} onPress={() => router.push('/membership/overview')}>
            <View style={[styles.qaIcon, { backgroundColor: '#FFF7ED' }]}>
              <IconSymbol name="star.fill" size={22} color="#F59E0B" />
            </View>
            <ThemedText style={styles.qaLabel}>Membership</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.qaBtn} onPress={() => router.push('/membership/wallet')}>
            <View style={[styles.qaIcon, { backgroundColor: '#F5F3FF' }]}>
              <IconSymbol name="creditcard.fill" size={22} color="#8B5CF6" />
            </View>
            <ThemedText style={styles.qaLabel}>Wallet</ThemedText>
          </TouchableOpacity>
        </View>

        {/* ─── Nearby Lots ─── */}
        <View style={styles.sectionRow}>
          <ThemedText style={styles.sectionTitle}>Available Lots</ThemedText>
          <TouchableOpacity onPress={() => router.push('/(tabs)/explore')}>
            <ThemedText style={styles.seeAll}>See all →</ThemedText>
          </TouchableOpacity>
        </View>

        {loadingLots ? (
          <ActivityIndicator color="#3B82F6" style={{ marginVertical: 16 }} />
        ) : lots.length === 0 ? (
          <ThemedText style={styles.emptyText}>No lots available right now.</ThemedText>
        ) : (
          <View style={styles.lotsContainer}>
            {lots.map((lot) => (
              <TouchableOpacity
                key={lot.lot_id}
                style={styles.lotCard}
                onPress={() => router.push(`/parking/${lot.lot_id}` as any)}>
                <View style={styles.lotCardLeft}>
                  <ThemedText style={styles.lotName} numberOfLines={1}>{lot.lotName}</ThemedText>
                  <ThemedText style={styles.lotAddress} numberOfLines={1}>{lot.address}</ThemedText>
                </View>
                <View style={styles.lotCardRight}>
                  <View style={[styles.availBadge, { backgroundColor: availabilityColor(lot) + '20' }]}>
                    <View style={[styles.availDot, { backgroundColor: availabilityColor(lot) }]} />
                    <ThemedText style={[styles.availText, { color: availabilityColor(lot) }]}>
                      {availabilityLabel(lot)}
                    </ThemedText>
                  </View>
                  <IconSymbol name="chevron.right" size={16} color="#CBD5E1" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ─── Recent Session ─── */}
        {hasMembership && (
          <>
            <ThemedText style={styles.sectionTitle}>Recent Session</ThemedText>
            {loadingSessions ? (
              <ActivityIndicator color="#3B82F6" style={{ marginVertical: 8 }} />
            ) : recentSession ? (
              <TouchableOpacity style={styles.sessionCard} onPress={() => router.push('/(tabs)/history')}>
                <View style={styles.sessionIconWrap}>
                  <IconSymbol name="clock.fill" size={22} color="#6366F1" />
                </View>
                <View style={styles.sessionInfo}>
                  <ThemedText style={styles.sessionLot}>{recentSession.lotName ?? 'Parking lot'}</ThemedText>
                  <ThemedText style={styles.sessionTime}>{timeAgo(recentSession.startTime)}</ThemedText>
                </View>
                <View style={styles.sessionAmount}>
                  <ThemedText style={styles.sessionAmountText}>
                    {recentSession.membershipCovered
                      ? 'Covered'
                      : `${recentSession.currency}${(recentSession.totalAmount ?? 0).toFixed(0)}`}
                  </ThemedText>
                  <View style={[styles.sessionBadge, recentSession.membershipCovered && styles.sessionBadgeMember]}>
                    <ThemedText style={[styles.sessionBadgeText, recentSession.membershipCovered && styles.sessionBadgeTextMember]}>
                      {recentSession.membershipCovered ? 'MEMBER' : 'PAID'}
                    </ThemedText>
                  </View>
                </View>
              </TouchableOpacity>
            ) : (
              <View style={styles.noSession}>
                <ThemedText style={styles.emptyText}>No completed sessions yet.</ThemedText>
              </View>
            )}
          </>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F5F9' },

  // Hero
  hero: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: { fontSize: 14, color: '#64748B', fontWeight: '500' },
  heroName: { fontSize: 24, fontWeight: '800', color: '#F8FAFC', marginTop: 2 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: '#334155' },

  scroll: { padding: 20, gap: 8 },

  // Membership Card
  membershipCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  activeSessionCard: {
    backgroundColor: '#0B1220',
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  membershipCardNone: { backgroundColor: '#334155' },
  membershipCardLeft: { flex: 1, gap: 4 },
  membershipBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  membershipBadgeText: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 1 },
  activeSessionBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  activeSessionBadgeText: { fontSize: 10, fontWeight: '700', color: '#86EFAC', letterSpacing: 1 },
  membershipTitle: { fontSize: 17, fontWeight: '800', color: '#F8FAFC' },
  membershipSub: { fontSize: 12, color: '#94A3B8' },
  membershipBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
  },
  membershipBtnCTA: { backgroundColor: '#3B82F6' },
  membershipBtnText: { fontSize: 13, fontWeight: '600', color: '#94A3B8' },
  membershipBtnCTAText: { color: '#FFFFFF' },

  // Section
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: 1, marginTop: 12, marginBottom: 8 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 8 },
  seeAll: { fontSize: 13, fontWeight: '600', color: '#3B82F6' },

  // Quick Actions
  quickActions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginBottom: 4 },
  qaBtn: { flex: 1, minWidth: '44%', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  qaBtnDisabled: { opacity: 0.5 },
  qaIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  qaLabel: { fontSize: 12, fontWeight: '600', color: '#0F172A', textAlign: 'center' },
  qaLabelDisabled: { color: '#94A3B8' },

  // Lots
  lotsContainer: { gap: 10, marginBottom: 4 },
  lotCard: {
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  lotCardLeft: { flex: 1, gap: 3 },
  lotCardRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lotName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  lotAddress: { fontSize: 12, color: '#94A3B8' },
  availBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  availDot: { width: 7, height: 7, borderRadius: 4 },
  availText: { fontSize: 12, fontWeight: '700' },

  // Session
  sessionCard: {
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16,
    flexDirection: 'row', alignItems: 'center', gap: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  sessionIconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  sessionInfo: { flex: 1, gap: 3 },
  sessionLot: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  sessionTime: { fontSize: 12, color: '#94A3B8' },
  sessionAmount: { alignItems: 'flex-end', gap: 4 },
  sessionAmountText: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  sessionBadge: { backgroundColor: '#E2E8F0', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  sessionBadgeMember: { backgroundColor: '#D1FAE5' },
  sessionBadgeText: { fontSize: 10, fontWeight: '700', color: '#475569' },
  sessionBadgeTextMember: { color: '#065F46' },

  // Empty
  noSession: { backgroundColor: '#FFF', borderRadius: 16, padding: 20, alignItems: 'center' },
  emptyText: { fontSize: 13, color: '#94A3B8', textAlign: 'center' },
});
