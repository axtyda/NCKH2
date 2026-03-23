import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { verifySepayMembershipPayment } from '@/api/memberships';
import { useAuth } from '@/hooks/useAuth';

type RouteParams = {
  payment_id?: string;
  paymentId?: string;
  transactionRef?: string;
  order_invoice_number?: string;
  session_id?: string;
};

export default function MembershipPaymentReturnScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { refreshUser } = useAuth();

  /** Pop plans/purchase/payment-return so hardware back does not return to checkout. */
  const exitToMembershipOverview = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissTo('/membership/overview');
    } else {
      router.replace('/membership/overview');
    }
  }, [router]);

  const paymentRef = useMemo(
    () =>
      params.payment_id ||
      params.paymentId ||
      params.transactionRef ||
      params.order_invoice_number ||
      params.session_id ||
      '',
    [params],
  );

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<'success' | 'pending' | 'failed' | 'cancelled' | 'error'>('pending');
  const [message, setMessage] = useState('Verifying payment with server...');
  const lastVerifiedPaymentRef = useRef<string>('');
  const successHandledRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!paymentRef) {
        if (!mounted) return;
        setStatus('error');
        setMessage('Missing payment reference from redirect. Please report this issue to support.');
        setLoading(false);
        return;
      }

      // Prevent repeated verify calls when effect re-runs due to rerenders/context updates.
      if (lastVerifiedPaymentRef.current === paymentRef) {
        return;
      }
      lastVerifiedPaymentRef.current = paymentRef;
      successHandledRef.current = false;

      try {
        const result = await verifySepayMembershipPayment(paymentRef);
        if (!mounted) return;

        setStatus(result.paymentStatus);
        setMessage(result.message || 'Payment verification completed.');
        setLoading(false);
        console.info('membership_verify_success', {
          transaction_ref: result.transactionRef,
          payment_status: result.paymentStatus,
          membership_status: result.membershipStatus,
        });

        // Always sync user from API after a successful payment so tabs (e.g. History) update
        // even if verify response lags membership activation.
        if (result.paymentStatus === 'success') {
          await refreshUser();
        }

        if (
          result.paymentStatus === 'success' &&
          result.membershipStatus === 'active' &&
          !successHandledRef.current
        ) {
          successHandledRef.current = true;
          Alert.alert('Membership activated', 'Your membership purchase was successful.', [
            { text: 'OK', onPress: exitToMembershipOverview },
          ]);
        }
      } catch (err: any) {
        if (!mounted) return;
        setStatus('error');
        setMessage(err?.message || 'Failed to verify payment status.');
        setLoading(false);
      }
    };

    run();
    return () => {
      mounted = false;
    };
  }, [paymentRef, refreshUser, exitToMembershipOverview]);

  const title =
    status === 'success'
      ? 'Payment successful'
      : status === 'pending'
      ? 'Payment processing'
      : status === 'failed'
      ? 'Payment failed'
      : status === 'cancelled'
      ? 'Payment cancelled'
      : 'Payment status unavailable';

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        {loading ? <ActivityIndicator size="large" color="#2563EB" /> : null}
        <ThemedText style={styles.title}>{title}</ThemedText>
        <ThemedText style={styles.message}>{message}</ThemedText>

        {status === 'pending' && !loading ? (
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => Alert.alert('Report issue', 'Please contact support and include your payment reference.')}>
            <ThemedText style={styles.primaryButtonText}>Report issue</ThemedText>
          </TouchableOpacity>
        ) : null}

        {status !== 'success' && !loading ? (
          <TouchableOpacity style={styles.secondaryButton} onPress={exitToMembershipOverview}>
            <ThemedText style={styles.secondaryButtonText}>Go to membership</ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
  },
  primaryButton: {
    marginTop: 8,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryButton: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  secondaryButtonText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
});

