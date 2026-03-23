import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, StyleSheet,
  TouchableOpacity, View, StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import {
  getMembershipPlans,
  loadCachedMembershipPlans,
  persistMembershipPlansCache,
  type MembershipPlan,
} from '@/api/memberships';
import { useAuth } from '@/hooks/useAuth';

function formatPrice(stat: MembershipPlan['stat']) {
  const value =
    typeof stat.price === 'object' && stat.price && '$numberDecimal' in stat.price
      ? Number((stat.price as any).$numberDecimal)
      : Number(stat.price as any);
  if (!Number.isFinite(value)) return '—';
  return `${value.toLocaleString()} VND`;
}

export default function MembershipPlansScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);

  useEffect(() => {
    let isMounted = true;
    setError(null);
    (async () => {
      const cached = await loadCachedMembershipPlans();
      if (cached?.data && isMounted) setPlans(cached.data);
      setLoading(true);
      try {
        const data = await getMembershipPlans();
        if (isMounted) { setPlans(data); void persistMembershipPlansCache(data); }
      } catch (err: any) {
        if (isMounted) setError(err?.message || 'Failed to load membership plans');
      } finally {
        if (isMounted) setLoading(false);
      }
    })();
    return () => { isMounted = false; };
  }, []);

  const currentPlanId = (user?.membership_plan as any)?.plan ?? null;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      {/* Hero Header */}
      <View style={styles.hero}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <IconSymbol name="chevron.left" size={22} color="#FFF" />
        </TouchableOpacity>
        <ThemedText style={styles.heroTitle}>Membership Plans</ThemedText>
        <View style={{ width: 38 }} />
      </View>

      {/* Subtitle banner */}
      <View style={styles.subtitleBanner}>
        <IconSymbol name="star.fill" size={16} color="#F59E0B" />
        <ThemedText style={styles.subtitleText}>Choose the plan that fits your needs</ThemedText>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#3B82F6" />
        </View>
      ) : error ? (
        <View style={styles.errorCard}>
          <ThemedText style={styles.errorText}>Couldn't load plans</ThemedText>
          <ThemedText style={styles.errorSub}>{error}</ThemedText>
        </View>
      ) : (
        <FlatList
          data={plans}
          keyExtractor={(item) => item.membership_id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isCurrent = currentPlanId && String(currentPlanId) === String(item._id);
            return (
              <TouchableOpacity
                style={[styles.planCard, isCurrent && styles.planCardCurrent]}
                disabled={!!isCurrent}
                onPress={() =>
                  router.push({
                    pathname: '/membership/purchase',
                    params: { membership_id: item.membership_id, name: item.name },
                  })
                }>
                {/* Top row */}
                <View style={styles.planCardTop}>
                  <View style={styles.planIconWrap}>
                    <IconSymbol name="star.fill" size={20} color={isCurrent ? '#F59E0B' : '#3B82F6'} />
                  </View>
                  {isCurrent && (
                    <View style={styles.currentBadge}>
                      <ThemedText style={styles.currentBadgeText}>Current Plan</ThemedText>
                    </View>
                  )}
                </View>

                <ThemedText style={[styles.planName, isCurrent && styles.planNameCurrent]}>
                  {item.name}
                </ThemedText>

                <View style={styles.planMeta}>
                  <View style={styles.metaItem}>
                    <ThemedText style={styles.metaLabel}>DURATION</ThemedText>
                    <ThemedText style={styles.metaValue}>
                      {item.stat.duration} month{item.stat.duration === 1 ? '' : 's'}
                    </ThemedText>
                  </View>
                  <View style={styles.metaDivider} />
                  <View style={styles.metaItem}>
                    <ThemedText style={styles.metaLabel}>PRICE</ThemedText>
                    <ThemedText style={[styles.metaValue, styles.priceText]}>
                      {formatPrice(item.stat)}
                    </ThemedText>
                  </View>
                </View>

                {!isCurrent && (
                  <View style={styles.selectRow}>
                    <ThemedText style={styles.selectText}>Select plan</ThemedText>
                    <IconSymbol name="chevron.right" size={16} color="#3B82F6" />
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F5F9' },

  // Hero
  hero: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },

  subtitleBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#1E293B',
    paddingHorizontal: 20, paddingVertical: 10,
  },
  subtitleText: { fontSize: 13, color: '#94A3B8' },

  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  listContent: { padding: 20, gap: 16 },

  // Plan card
  planCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  planCardCurrent: {
    backgroundColor: '#0F172A',
    borderColor: '#F59E0B',
  },

  planCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },
  currentBadge: {
    backgroundColor: '#F59E0B',
    borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  currentBadgeText: { fontSize: 11, fontWeight: '700', color: '#0F172A' },

  planName: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  planNameCurrent: { color: '#F8FAFC' },

  planMeta: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  metaDivider: { width: 1, height: 32, backgroundColor: '#E2E8F0' },
  metaItem: { gap: 2 },
  metaLabel: { fontSize: 10, fontWeight: '700', color: '#94A3B8', letterSpacing: 1 },
  metaValue: { fontSize: 15, fontWeight: '700', color: '#1E293B' },
  priceText: { color: '#3B82F6' },

  selectRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
  selectText: { fontSize: 14, fontWeight: '600', color: '#3B82F6' },

  // Error
  errorCard: {
    margin: 20, backgroundColor: '#FEF2F2', borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: '#FECACA', gap: 4,
  },
  errorText: { fontSize: 16, fontWeight: '700', color: '#DC2626' },
  errorSub: { fontSize: 13, color: '#EF4444' },
});
