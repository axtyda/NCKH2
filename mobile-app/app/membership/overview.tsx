import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';
import { getCurrentUserWithMembership, getMembershipPlans, type MembershipPlan } from '@/api/memberships';

function formatDate(date?: string) {
  if (!date) return 'N/A';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString();
}

export default function MembershipOverviewScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membershipPlan, setMembershipPlan] = useState<
    | {
        status?: 'yes' | 'no';
        start_date?: string;
        end_date?: string;
      }
    | null
  >(null);
  const [currentPlanName, setCurrentPlanName] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (!user) return;

    setLoading(true);
    setError(null);

    getCurrentUserWithMembership(user.user_id)
      .then(async (u) => {
        if (!isMounted) return;
        const plan = (u as any).membership_plan ?? null;
        setMembershipPlan(plan);
        if (plan?.plan) {
          const plans = await getMembershipPlans();
          const matched = plans.find((p: MembershipPlan) => String(p._id) === String(plan.plan));
          if (matched && isMounted) {
            setCurrentPlanName(matched.name);
          }
        } else {
          setCurrentPlanName(null);
        }
      })
      .catch((err: any) => {
        if (!isMounted) return;
        setError(err?.message || 'Failed to load membership');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user]);

  if (!user) {
    return null;
  }

  const now = new Date();
  const end = membershipPlan?.end_date ? new Date(membershipPlan.end_date) : null;
  const isActive = membershipPlan?.status === 'yes' && (!end || end >= now);
  const isExpired = membershipPlan?.status === 'yes' && !!end && end < now;
  const status = isActive ? 'Active' : isExpired ? 'Expired' : 'None';

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedText type="title" style={styles.heading}>
          Membership
        </ThemedText>

        {loading ? (
          <ActivityIndicator />
        ) : error ? (
          <View style={styles.card}>
            <ThemedText type="subtitle">Couldn&apos;t load membership</ThemedText>
            <ThemedText>{error}</ThemedText>
          </View>
        ) : (
          <View style={styles.card}>
            <ThemedText type="subtitle">Status: {status}</ThemedText>
            {currentPlanName && isActive && (
              <ThemedText>Current plan: {currentPlanName}</ThemedText>
            )}
            {membershipPlan?.status === 'yes' && (
              <>
                <ThemedText>Start date: {formatDate(membershipPlan.start_date)}</ThemedText>
                <ThemedText>End date: {formatDate(membershipPlan.end_date)}</ThemedText>
              </>
            )}
            {isExpired && (
              <ThemedText style={styles.warning}>
                Your membership has expired. You can renew or change plans below.
              </ThemedText>
            )}
            {!membershipPlan && (
              <ThemedText>
                You don&apos;t have a membership yet. Browse plans to get started.
              </ThemedText>
            )}
          </View>
        )}

        <View style={styles.actions}>
          <ThemedText
            type="link"
            style={styles.link}
            onPress={() => router.push('/membership/plans')}>
            Browse membership plans
          </ThemedText>
          <ThemedText
            type="link"
            style={styles.link}
            onPress={() => router.push('/membership/wallet')}>
            Manage payment wallet & auto-renew
          </ThemedText>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
  },
  scrollContent: {
    gap: 16,
  },
  heading: {
    marginBottom: 4,
  },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 4,
  },
  actions: {
    marginTop: 16,
  },
  link: {
    marginTop: 4,
  },
  warning: {
    marginTop: 8,
  },
});

