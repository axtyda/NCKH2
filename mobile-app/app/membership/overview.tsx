import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, StatusBar } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useAuth } from '@/hooks/useAuth';
import {
  getMembershipPlans,
  loadCachedMembershipPlans,
  persistMembershipPlansCache,
  type MembershipPlan,
} from '@/api/memberships';

function formatDate(date?: string) {
  if (!date) return 'N/A';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function daysLeft(endDate?: string): number | null {
  if (!endDate) return null;
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return null;
  const diff = Math.ceil((end.getTime() - Date.now()) / 86400000);
  return diff;
}

export default function MembershipOverviewScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [currentPlanName, setCurrentPlanName] = useState<string | null>(null);

  const membershipPlan = (user?.membership_plan as any) ?? null;

  useEffect(() => {
    let isMounted = true;
    if (!membershipPlan?.plan) { setCurrentPlanName(null); return; }
    const resolveName = (plans: MembershipPlan[]) => {
      const matched = plans.find((p) => String(p._id) === String(membershipPlan.plan));
      return matched ? matched.name : null;
    };
    (async () => {
      const cached = await loadCachedMembershipPlans();
      if (cached?.data && isMounted) setCurrentPlanName(resolveName(cached.data));
      getMembershipPlans()
        .then((plans) => { if (isMounted) { setCurrentPlanName(resolveName(plans)); void persistMembershipPlansCache(plans); } })
        .catch(() => { if (isMounted) setCurrentPlanName(null); });
    })();
    return () => { isMounted = false; };
  }, [membershipPlan?.plan]);

  if (!user) return null;

  const now = new Date();
  const end = membershipPlan?.end_date ? new Date(membershipPlan.end_date) : null;
  const isActive = membershipPlan?.status === 'yes' && (!end || end >= now);
  const isExpired = membershipPlan?.status === 'yes' && !!end && end < now;
  const remaining = daysLeft(membershipPlan?.end_date);

  // Status colors
  const statusColor = isActive ? '#10B981' : isExpired ? '#EF4444' : '#94A3B8';
  const statusLabel = isActive ? 'Active' : isExpired ? 'Expired' : 'No membership';
  const headerGradientTop = isActive ? '#0F172A' : '#1E293B';

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />

      {/* Hero Header */}
      <View style={[styles.heroHeader, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <IconSymbol name="chevron.left" size={22} color="#FFF" />
        </TouchableOpacity>
        <ThemedText style={styles.heroTitle}>Membership</ThemedText>
        <View style={{ width: 38 }} />
      </View>

      {/* Membership Card */}
      <View style={styles.cardWrapper}>
        <View style={[styles.membershipCard, !isActive && styles.membershipCardInactive]}>
          {/* Card Top */}
          <View style={styles.cardTop}>
            <View>
              <ThemedText style={styles.cardLabel}>STATUS</ThemedText>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                <ThemedText style={[styles.statusText, { color: statusColor }]}>{statusLabel}</ThemedText>
              </View>
            </View>
            <IconSymbol name="star.fill" size={32} color={isActive ? '#F59E0B' : '#475569'} />
          </View>

          {/* Divider */}
          <View style={styles.cardDivider} />

          {/* Card Details */}
          {isActive ? (
            <View style={styles.cardDetails}>
              <View style={styles.detailItem}>
                <ThemedText style={styles.detailLabel}>PLAN</ThemedText>
                <ThemedText style={styles.detailValue}>{currentPlanName ?? '—'}</ThemedText>
              </View>
              <View style={styles.detailItem}>
                <ThemedText style={styles.detailLabel}>VALID FROM</ThemedText>
                <ThemedText style={styles.detailValue}>{formatDate(membershipPlan?.start_date)}</ThemedText>
              </View>
              <View style={styles.detailItem}>
                <ThemedText style={styles.detailLabel}>EXPIRES</ThemedText>
                <ThemedText style={styles.detailValue}>{formatDate(membershipPlan?.end_date)}</ThemedText>
              </View>
              {remaining !== null && remaining > 0 && (
                <View style={styles.detailItem}>
                  <ThemedText style={styles.detailLabel}>REMAINING</ThemedText>
                  <ThemedText style={[styles.detailValue, { color: remaining <= 7 ? '#F59E0B' : '#10B981' }]}>
                    {remaining} days
                  </ThemedText>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.emptyCardBody}>
              <ThemedText style={styles.emptyCardText}>
                {isExpired
                  ? 'Your membership has expired. Renew your plan to continue enjoying benefits.'
                  : "You don't have an active membership yet. Browse our plans to get started."}
              </ThemedText>
            </View>
          )}
        </View>
      </View>

      {/* Action Buttons */}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedText style={styles.sectionTitle}>Actions</ThemedText>

        <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/membership/plans')}>
          <View style={[styles.actionIcon, { backgroundColor: '#EFF6FF' }]}>
            <IconSymbol name="plus.circle.fill" size={22} color="#3B82F6" />
          </View>
          <View style={styles.actionText}>
            <ThemedText style={styles.actionTitle}>{isActive ? 'Change Plan' : 'Browse Plans'}</ThemedText>
            <ThemedText style={styles.actionSub}>View available membership options</ThemedText>
          </View>
          <IconSymbol name="chevron.right" size={18} color="#CBD5E1" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/membership/wallet')}>
          <View style={[styles.actionIcon, { backgroundColor: '#F0FDF4' }]}>
            <IconSymbol name="creditcard.fill" size={22} color="#10B981" />
          </View>
          <View style={styles.actionText}>
            <ThemedText style={styles.actionTitle}>E-Wallet & Auto-Renew</ThemedText>
            <ThemedText style={styles.actionSub}>Manage payment & renewal settings</ThemedText>
          </View>
          <IconSymbol name="chevron.right" size={18} color="#CBD5E1" />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F5F9' },

  // Hero Header
  heroHeader: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingBottom: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },

  // Card
  cardWrapper: { marginTop: -60, paddingHorizontal: 20 },
  membershipCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  membershipCardInactive: { backgroundColor: '#334155' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardLabel: { fontSize: 11, color: '#94A3B8', fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 18, fontWeight: '700' },
  cardDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 16 },
  cardDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  detailItem: { minWidth: '40%', gap: 2 },
  detailLabel: { fontSize: 10, color: '#64748B', fontWeight: '700', letterSpacing: 1 },
  detailValue: { fontSize: 14, color: '#F1F5F9', fontWeight: '600' },
  emptyCardBody: { paddingTop: 4 },
  emptyCardText: { color: '#94A3B8', fontSize: 14, lineHeight: 20 },

  // Scroll actions
  scrollContent: { padding: 20, gap: 12, paddingTop: 24 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  actionButton: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  actionIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, gap: 2 },
  actionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  actionSub: { fontSize: 12, color: '#94A3B8' },
});
