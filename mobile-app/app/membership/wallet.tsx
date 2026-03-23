import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, View, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useAuth } from '@/hooks/useAuth';
import { getWallet, type WalletPaymentMethod, updateAutoRenew } from '@/api/wallet';

const COLORS = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  secondary: '#64748B',
  success: '#10B981',
  textTitle: '#0F172A',
  textLight: '#F8FAFC',
  border: '#E2E8F0',
  walletCardStart: '#4F46E5',
  walletCardEnd: '#3B82F6',
};

export default function WalletScreen() {
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [walletAutoRenew, setWalletAutoRenew] = useState(false);
  const [walletId, setWalletId] = useState<string>('');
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
        setWalletId(data.wallet.wallet_id);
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

  if (!user) return null;

  const activeMethods = methods.filter((m) => m.status === 'active');
  const canEnableAutoRenew = activeMethods.length > 0 && (user.membership_plan as any)?.status === 'yes';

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
      // Revert optimism if failed
      setWalletAutoRenew(!next);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <IconSymbol name="chevron.left" size={24} color={COLORS.textTitle} />
        </TouchableOpacity>
        <ThemedText style={styles.headerTitle}>E-Wallet</ThemedText>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : error ? (
          <View style={styles.card}>
            <ThemedText type="subtitle">Couldn't load wallet</ThemedText>
            <ThemedText style={{ color: COLORS.secondary, marginTop: 8 }}>{error}</ThemedText>
          </View>
        ) : (
          <>
            {/* E-Wallet Card */}
            <View style={styles.walletCard}>
              <View style={styles.walletCardHeader}>
                <ThemedText style={styles.walletCardTitle}>CarPark Pay</ThemedText>
                <IconSymbol name="creditcard.fill" size={24} color={COLORS.textLight} />
              </View>
              
              <View style={styles.walletBalanceContainer}>
                <ThemedText style={styles.walletBalanceLabel}>Available Balance</ThemedText>
                {/* Mocking balance because API doesn't provide it */}
                <ThemedText style={styles.walletBalanceAmount}>$0.00</ThemedText>
              </View>

              <View style={styles.walletCardFooter}>
                <ThemedText style={styles.walletIdText}>ID: {walletId.toUpperCase().slice(0, 12)}...</ThemedText>
                <TouchableOpacity style={styles.topUpButton}>
                  <ThemedText style={styles.topUpButtonText}>Top Up</ThemedText>
                </TouchableOpacity>
              </View>
            </View>

            {/* Auto-renew Settings */}
            <ThemedText style={styles.sectionHeader}>Subscription Settings</ThemedText>
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 16 }}>
                  <ThemedText style={styles.cardTitle}>Auto-renew membership</ThemedText>
                  <ThemedText style={styles.cardSubtitle}>
                    Automatically renew your active membership before it expires using your saved payment method.
                  </ThemedText>
                </View>
                <Switch
                  value={walletAutoRenew}
                  onValueChange={handleToggleAutoRenew}
                  disabled={updating}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>
            </View>

            {/* Payment Methods */}
            <ThemedText style={styles.sectionHeader}>Saved Payment Methods</ThemedText>
            <View style={styles.card}>
              {activeMethods.length === 0 ? (
                <View style={styles.emptyMethods}>
                  <IconSymbol name="creditcard" size={32} color={COLORS.secondary} />
                  <ThemedText style={styles.emptyMethodsText}>
                    You don't have any saved payment methods.
                  </ThemedText>
                </View>
              ) : (
                activeMethods.map((m, index) => (
                  <View key={m.id} style={[styles.methodRow, index < activeMethods.length - 1 && styles.methodRowBorder]}>
                    <View style={styles.methodIconContainer}>
                      <IconSymbol name="creditcard.fill" size={20} color={COLORS.primary} />
                    </View>
                    <View style={styles.methodInfo}>
                      <ThemedText style={styles.methodLabel}>{m.label || m.provider}</ThemedText>
                      <ThemedText style={styles.methodStatus}>Active</ThemedText>
                    </View>
                    {m.id === (user?.membership_plan as any)?.wallet_payment_method_id && (
                      <View style={styles.defaultBadge}>
                        <ThemedText style={styles.defaultBadgeText}>Default</ThemedText>
                      </View>
                    )}
                  </View>
                ))
              )}

              <TouchableOpacity style={styles.addMethodButton}>
                <IconSymbol name="plus.circle.fill" size={20} color={COLORS.primary} />
                <ThemedText style={styles.addMethodText}>Add Payment Method</ThemedText>
              </TouchableOpacity>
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
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60, // approximate safe area
    paddingBottom: 16,
    backgroundColor: COLORS.surface,
  },
  backButton: {
    width: 40, height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textTitle,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
    gap: 16,
  },
  walletCard: {
    backgroundColor: COLORS.walletCardStart, // Simplified fallback for gradient
    borderRadius: 24,
    padding: 24,
    shadowColor: COLORS.walletCardStart,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  walletCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  walletCardTitle: {
    color: COLORS.textLight,
    fontSize: 16,
    fontWeight: '600',
    opacity: 0.9,
  },
  walletBalanceContainer: {
    marginBottom: 24,
  },
  walletBalanceLabel: {
    color: COLORS.textLight,
    fontSize: 14,
    opacity: 0.8,
    marginBottom: 4,
  },
  walletBalanceAmount: {
    color: COLORS.textLight,
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1,
  },
  walletCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletIdText: {
    color: COLORS.textLight,
    fontSize: 12,
    opacity: 0.7,
    fontFamily: 'monospace',
  },
  topUpButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  topUpButtonText: {
    color: COLORS.textLight,
    fontWeight: '700',
    fontSize: 13,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textTitle,
    marginTop: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 3,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textTitle,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    color: COLORS.secondary,
    lineHeight: 18,
  },
  emptyMethods: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 12,
  },
  emptyMethodsText: {
    color: COLORS.secondary,
    fontSize: 14,
    textAlign: 'center',
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  methodRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  methodIconContainer: {
    width: 40, height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  methodInfo: {
    flex: 1,
  },
  methodLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textTitle,
  },
  methodStatus: {
    fontSize: 12,
    color: COLORS.success,
    marginTop: 2,
  },
  defaultBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  defaultBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  addMethodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 16,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  addMethodText: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: 14,
  },
});
