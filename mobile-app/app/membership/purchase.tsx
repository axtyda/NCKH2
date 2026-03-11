import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Switch, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { initiateSepayMembershipPurchase } from '@/api/memberships';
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
  const [saveForAutoRenew, setSaveForAutoRenew] = useState(true);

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
      const { payment_url } = await initiateSepayMembershipPurchase(membershipId, {
        savePaymentMethod: saveForAutoRenew,
      });

      await WebBrowser.openBrowserAsync(payment_url);

      // We cannot know exactly when payment completes; membership will be updated by webhook.
      await refreshUser();
      Alert.alert(
        'Payment started',
        'We opened the payment page for your membership. After successful payment, your membership will be activated automatically. You can return to the Account tab to check your status.',
        [
          {
            text: 'OK',
            onPress: () => router.replace('/(tabs)/account'),
          },
        ],
      );
    } catch (err: any) {
      console.error('Membership payment error', err);

      // Backend/API error (from authorizedFetch)
      if (err && typeof err === 'object' && 'status' in err) {
        const message =
          (err as any).message || 'Membership payment could not be started. Please try again.';
        setError(message);
      } else {
        // Likely a Linking / URL issue
        setError(
          'We could not open the payment page. Please check your internet connection and try again.',
        );
      }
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
          When you confirm, we will redirect you to our payment gateway to complete the purchase. Your membership will be applied automatically after successful payment.
        </ThemedText>
        <View style={styles.rowBetween}>
          <ThemedText>Save this payment method for auto-renew</ThemedText>
          <Switch value={saveForAutoRenew} onValueChange={setSaveForAutoRenew} />
        </View>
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
  rowBetween: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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

