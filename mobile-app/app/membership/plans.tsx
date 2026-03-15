import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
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
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);

  useEffect(() => {
    let isMounted = true;
    setError(null);

    (async () => {
      const cached = await loadCachedMembershipPlans();
      if (cached?.data && isMounted) {
        setPlans(cached.data);
      }
      setLoading(true);
      try {
        const data = await getMembershipPlans();
        if (isMounted) {
          setPlans(data);
          void persistMembershipPlansCache(data);
        }
      } catch (err: any) {
        if (isMounted) setError(err?.message || 'Failed to load membership plans');
      } finally {
        if (isMounted) setLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const currentPlanId = (user?.membership_plan as any)?.plan ?? null;

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.heading}>
        Membership plans
      </ThemedText>
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <View style={styles.card}>
          <ThemedText type="subtitle">Couldn&apos;t load plans</ThemedText>
          <ThemedText>{error}</ThemedText>
        </View>
      ) : (
        <FlatList
          data={plans}
          keyExtractor={(item) => item.membership_id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isCurrent =
              currentPlanId && String(currentPlanId) === String(item._id);
            return (
              <TouchableOpacity
                style={[styles.card, isCurrent && styles.currentCard]}
                disabled={isCurrent}
                onPress={() =>
                  router.push({
                    pathname: '/membership/purchase',
                    params: { membership_id: item.membership_id, name: item.name },
                  })
                }>
                <ThemedText type="subtitle">
                  {item.name}
                  {isCurrent ? ' (Current)' : ''}
                </ThemedText>
                <ThemedText>
                  Duration: {item.stat.duration} month{item.stat.duration === 1 ? '' : 's'}
                </ThemedText>
                <ThemedText>Price: {formatPrice(item.stat)}</ThemedText>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
  },
  heading: {
    marginBottom: 12,
  },
  listContent: {
    gap: 12,
    paddingBottom: 24,
  },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 4,
  },
  currentCard: {
    opacity: 0.6,
  },
});

