import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, StyleSheet, Switch, View,
  TouchableOpacity, ScrollView, StatusBar,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { initiateSepayMembershipPurchase } from '@/api/memberships';
import { useAuth } from '@/hooks/useAuth';

type RouteParams = {
  membership_id?: string;
  name?: string;
};

export default function MembershipPurchaseScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
      const deepLinkReturnUrl = Linking.createURL('/membership/payment-return');
      const mobileDeepLinkBase = Linking.createURL('/').replace(/\/+$/, '');
      const { payment_id, payment_url } = await initiateSepayMembershipPurchase(membershipId, {
        savePaymentMethod: saveForAutoRenew,
        mobileDeepLinkBase,
      });

      const result = await WebBrowser.openAuthSessionAsync(payment_url, deepLinkReturnUrl);
      console.info('payment_redirect_received', {
        payment_id,
        auth_session_type: result.type,
      });

      if (result.type === 'success' && result.url) {
        const parsed = Linking.parse(result.url);
        const query = (parsed.queryParams || {}) as Record<string, string | string[] | undefined>;
        const first = (value: string | string[] | undefined) =>
          Array.isArray(value) ? value[0] : value;
        const redirectPaymentRef =
          first(query.payment_id) ||
          first(query.paymentId) ||
          first(query.transactionRef) ||
          first(query.order_invoice_number) ||
          first(query.session_id) ||
          payment_id;

        router.replace({
          pathname: '/membership/payment-return',
          params: {
            payment_id: redirectPaymentRef,
            provider_status: first(query.status) || first(query.payment_status) || '',
            gateway_status: first(query.gateway_status) || '',
          },
        });
        return;
      }

      if (result.type === 'cancel') {
        Alert.alert('Payment not completed', 'You cancelled the payment flow.');
        return;
      }

      // Dismissed/unknown: keep user in flow with clear guidance.
      Alert.alert(
        'Payment in progress',
        'If you already completed payment, please wait for redirect or open your membership screen to check status.',
      );
      await refreshUser();
    } catch (err: any) {
      console.warn('Membership payment error', err);
      setError(
        err?.message || 'We could not open the payment page. Please check your connection and try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      {/* Dark Hero Header */}
      <View style={styles.hero}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton} disabled={isSubmitting}>
          <IconSymbol name="chevron.left" size={22} color="#FFF" />
        </TouchableOpacity>
        <ThemedText style={styles.heroTitle}>Checkout</ThemedText>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Plan Card */}
        <View style={styles.planCard}>
          <View style={styles.planCardHeader}>
            <IconSymbol name="star.fill" size={22} color="#F59E0B" />
            <ThemedText style={styles.planLabel}>SELECTED PLAN</ThemedText>
          </View>
          <ThemedText style={styles.planName}>{name}</ThemedText>
          <ThemedText style={styles.planDesc}>
            After confirming, you'll be redirected to our secure payment gateway. Your membership activates automatically once payment is complete.
          </ThemedText>
        </View>

        {/* Auto-renew toggle */}
        <View style={styles.settingsCard}>
          <View style={styles.settingRow}>
            <View style={[styles.settingIcon, { backgroundColor: '#EFF6FF' }]}>
              <IconSymbol name="arrow.left.and.right" size={18} color="#3B82F6" />
            </View>
            <View style={styles.settingText}>
              <ThemedText style={styles.settingTitle}>Auto-renew</ThemedText>
              <ThemedText style={styles.settingDesc}>Save payment method for renewal</ThemedText>
            </View>
            <Switch
              value={saveForAutoRenew}
              onValueChange={setSaveForAutoRenew}
              trackColor={{ false: '#E2E8F0', true: '#3B82F6' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Error */}
        {error && (
          <View style={styles.errorCard}>
            <ThemedText style={styles.errorText}>{error}</ThemedText>
            <TouchableOpacity onPress={() => Alert.alert('Report an issue', 'Contact support and mention that membership was not applied after purchase.')}>
              <ThemedText style={styles.reportLink}>Report an issue →</ThemedText>
            </TouchableOpacity>
          </View>
        )}

        {/* Security note */}
        <View style={styles.secureRow}>
          <IconSymbol name="lock.fill" size={14} color="#94A3B8" />
          <ThemedText style={styles.secureText}>Payments are encrypted & secured by SePay</ThemedText>
        </View>
      </ScrollView>

      {/* Bottom Actions */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()} disabled={isSubmitting}>
          <ThemedText style={styles.cancelText}>Cancel</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.confirmButton, isSubmitting && styles.confirmButtonDisabled]}
          onPress={handlePurchase}
          disabled={isSubmitting}>
          {isSubmitting
            ? <ActivityIndicator color="#FFF" size="small" />
            : <ThemedText style={styles.confirmText}>Confirm & Pay</ThemedText>
          }
        </TouchableOpacity>
      </View>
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

  // Scroll
  scroll: { padding: 20, gap: 16 },

  // Plan card
  planCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  planCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  planLabel: { fontSize: 11, color: '#64748B', fontWeight: '700', letterSpacing: 1.2 },
  planName: { fontSize: 22, fontWeight: '800', color: '#F8FAFC' },
  planDesc: { fontSize: 13, color: '#94A3B8', lineHeight: 20 },

  // Settings card
  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  settingIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  settingText: { flex: 1 },
  settingTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  settingDesc: { fontSize: 12, color: '#94A3B8' },

  // Error
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 6,
  },
  errorText: { fontSize: 13, color: '#DC2626' },
  reportLink: { fontSize: 13, color: '#3B82F6', fontWeight: '600' },

  // Secure note
  secureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: 0.7 },
  secureText: { fontSize: 12, color: '#94A3B8' },

  // Bottom bar
  bottomBar: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: '#64748B' },
  confirmButton: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  confirmButtonDisabled: { opacity: 0.6 },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
