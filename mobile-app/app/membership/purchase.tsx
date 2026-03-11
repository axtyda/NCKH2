import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { purchaseMembership } from '@/api/memberships';
import { useAuth } from '@/hooks/useAuth';

type RouteParams = {
  membership_id?: string;
  name?: string;
};

export default function MembershipPurchaseScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const membershipId = params.membership_id ?? '';
  const name = params.name ?? 'Selected membership';

  const handlePurchase = async () => {
    if (!membershipId) {
      Alert.alert('Error', 'Missing membership plan');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await purchaseMembership(membershipId);
      await refreshUser();
      Alert.alert(
        'Membership activated',
        'You now have an active membership and can view your usage history in the History tab.',
        [
          {
            text: 'OK',
            onPress: () => router.replace('/(tabs)/account'),
          },
        ],
      );
    } catch (err: any) {
      // Always show a clean English error message, regardless of backend wording.
      setError('Membership purchase failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.heading}>
        Confirm membership
      </ThemedText>
      <View style={styles.card}>
        <ThemedText type="subtitle">{name}</ThemedText>
        <ThemedText>
          When you confirm, we will apply this membership to your account after verifying payment.
        </ThemedText>
      </View>

      {error && (
        <View style={styles.errorCard}>
          <ThemedText>{error}</ThemedText>
          <ThemedText
            type="link"
            style={styles.reportLink}
            onPress={() => {
              Alert.alert(
                'Report an issue',
                'Please contact support and mention that membership was not applied after purchase.',
              );
            }}>
            Report an issue
          </ThemedText>
        </View>
      )}

      <View style={styles.actions}>
        <ThemedText
          type="link"
          style={styles.cancelLink}
          onPress={() => router.back()}
          disabled={isSubmitting}>
          Cancel
        </ThemedText>
        <ThemedText
          type="link"
          style={styles.confirmLink}
          onPress={handlePurchase}
          disabled={isSubmitting}>
          {isSubmitting ? <ActivityIndicator /> : 'Confirm membership'}
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    gap: 16,
  },
  heading: {
    marginBottom: 4,
  },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 8,
  },
  actions: {
    marginTop: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancelLink: {
    color: '#555',
  },
  confirmLink: {
    color: '#007AFF',
  },
  errorCard: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,0,0,0.08)',
    gap: 4,
  },
  reportLink: {
    marginTop: 4,
  },
});

