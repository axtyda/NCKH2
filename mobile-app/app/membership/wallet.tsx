import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';
import { getWallet, type WalletPaymentMethod, updateAutoRenew } from '@/api/wallet';

export default function WalletScreen() {
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [walletAutoRenew, setWalletAutoRenew] = useState(false);
  const [methods, setMethods] = useState<WalletPaymentMethod[]>([]);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!user) return;

    setLoading(true);
    setError(null);

    getWallet()
      .then((data) => {
        if (!isMounted) return;
        setWalletAutoRenew(data.wallet.auto_renew_enabled);
        setMethods(data.payment_methods);
      })
      .catch((err: any) => {
        if (!isMounted) return;
        setError(err?.message || 'Failed to load wallet');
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

  const activeMethods = methods.filter((m) => m.status === 'active');
  const canEnableAutoRenew =
    activeMethods.length > 0 && (user.membership_plan as any)?.status === 'yes';

  const handleToggleAutoRenew = async (next: boolean) => {
    if (!canEnableAutoRenew && next) {
      Alert.alert(
        'Cannot enable auto-renew',
        'You need an active membership and at least one active payment method before enabling auto-renew.',
      );
      return;
    }

    setUpdating(true);
    setError(null);

    try {
      const methodId = activeMethods[0]?.id;
      const data = await updateAutoRenew({
        enabled: next,
        paymentMethodId: next ? methodId : undefined,
      });
      setWalletAutoRenew(data?.auto_renew_enabled ?? false);
    } catch (err: any) {
      setError(err?.message || 'Failed to update auto-renew');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedText type="title" style={styles.heading}>
          Payment wallet
        </ThemedText>

        {loading ? (
          <ActivityIndicator />
        ) : error ? (
          <View style={styles.card}>
            <ThemedText type="subtitle">Couldn&apos;t load wallet</ThemedText>
            <ThemedText>{error}</ThemedText>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <ThemedText type="subtitle">Auto-renew membership</ThemedText>
              <View style={styles.row}>
                <ThemedText>
                  Automatically renew your active membership before it expires using your saved
                  payment method.
                </ThemedText>
              </View>
              <View style={styles.rowBetween}>
                <ThemedText>Enable auto-renew</ThemedText>
                <Switch
                  value={walletAutoRenew}
                  onValueChange={handleToggleAutoRenew}
                  disabled={updating}
                />
              </View>
            </View>

            <View style={styles.card}>
              <ThemedText type="subtitle">Payment methods</ThemedText>
              {activeMethods.length === 0 ? (
                <ThemedText>
                  You don&apos;t have any saved payment methods yet. They will appear here once
                  they are added.
                </ThemedText>
              ) : (
                activeMethods.map((m) => (
                  <View key={m.id} style={styles.methodRow}>
                    <ThemedText>{m.label || m.provider}</ThemedText>
                  </View>
                ))
              )}
            </View>

            <View style={styles.actions}>
              <ThemedText
                type="link"
                style={styles.link}
                onPress={() => router.push('/membership/overview')}>
                Back to membership overview
              </ThemedText>
            </View>
          </>
        )}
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
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  rowBetween: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  methodRow: {
    paddingVertical: 4,
  },
  actions: {
    marginTop: 16,
  },
  link: {
    marginTop: 4,
  },
});

