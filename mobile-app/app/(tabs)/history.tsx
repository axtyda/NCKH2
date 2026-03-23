import React, { useState, useEffect, useCallback } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { getUserSessions, getSessionById, MobileSessionSummary, MobileSessionDetail } from '@/api/parking';

const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  divider: 'rgba(0,0,0,0.05)',
  success: '#10B981',
  danger: '#EF4444',
};

export default function HistoryListScreen() {
  const [sessions, setSessions] = useState<MobileSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionDetail, setSessionDetail] = useState<MobileSessionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(false);

  const fetchSessions = useCallback((mode: 'initial' | 'manual' | 'silent' = 'initial') => {
    if (mode === 'manual') {
      setRefreshing(true);
    } else if (mode === 'initial') {
      setLoading(true);
    }

    getUserSessions()
      .then(res => {
        setSessions(res.data || []);
      })
      .catch(err => {
        console.warn('Failed to fetch sessions:', err);
      })
      .finally(() => {
        if (mode === 'manual') {
          setRefreshing(false);
        } else if (mode === 'initial') {
          setLoading(false);
        }
      });
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchSessions('silent');
    }, 30000);

    return () => clearInterval(intervalId);
  }, [fetchSessions]);

  const handleRefresh = useCallback(() => {
    fetchSessions('manual');
  }, [fetchSessions]);

  const handleReloadButton = useCallback(() => {
    fetchSessions('manual');
  }, [fetchSessions]);

  useEffect(() => {
    if (!selectedSessionId) return;
    const stillExists = sessions.some(session => session.id === selectedSessionId);
    if (!stillExists) {
      setSelectedSessionId(null);
    }
  }, [sessions, selectedSessionId]);

  useEffect(() => {
    if (!selectedSessionId) return;
    const intervalId = setInterval(() => {
      getSessionById(selectedSessionId)
        .then(res => {
          setSessionDetail(res);
        })
        .catch(err => {
          console.warn('Failed to auto-refresh session detail:', err);
        });
    }, 30000);

    return () => clearInterval(intervalId);
  }, [selectedSessionId]);

  useEffect(() => {
    if (!selectedSessionId) {
      setSessionDetail(null);
      setDetailError(false);
      return;
    }
    let mounted = true;
    setLoadingDetail(true);
    setDetailError(false);
    // getSessionById API call
    getSessionById(selectedSessionId)
      .then(res => {
        if (mounted) {
          setSessionDetail(res);
          setLoadingDetail(false);
        }
      })
      .catch(err => {
        if (mounted) {
          setLoadingDetail(false);
          setDetailError(true);
          console.warn('Failed to fetch session detail:', err);
        }
      });
    return () => { mounted = false; };
  }, [selectedSessionId]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemedView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <ThemedText type="title" style={styles.title}>History</ThemedText>
            <TouchableOpacity style={styles.refreshButton} onPress={handleReloadButton}>
              <IconSymbol size={18} name="arrow.clockwise" color={COLORS.primary} />
              <ThemedText style={styles.refreshButtonText}>Reload</ThemedText>
            </TouchableOpacity>
          </View>
          <ThemedText style={styles.subtitle}>Past completed sessions & receipts. Auto-refreshes every 30s.</ThemedText>
        </View>

        <View style={styles.content}>
          <View style={styles.historyColumn}>
            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
            ) : (
              <FlatList
                data={sessions}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    tintColor={COLORS.primary}
                    colors={[COLORS.primary]}
                  />
                }
                ListEmptyComponent={
                  <ThemedText style={{ textAlign: 'center', marginTop: 24, color: COLORS.textBody }}>No past sessions found.</ThemedText>
                }
                renderItem={({ item }) => {
                  const isSelected = item.id === selectedSessionId;
                  const formattedDate = new Date(item.startTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

                  return (
                    <TouchableOpacity
                      style={[styles.historyCard, isSelected && styles.historyCardSelected]}
                      onPress={() => setSelectedSessionId(item.id)}>
                      <View style={styles.historyMain}>
                        <ThemedText type="defaultSemiBold" style={styles.historyTitle}>{item.lotName || 'Unknown Lot'}</ThemedText>
                        <ThemedText style={styles.historyDate}>{formattedDate}</ThemedText>
                      </View>
                      <View style={styles.historySide}>
                        <ThemedText style={styles.historyAmount}>
                          {item.membershipCovered ? 'Covered' : `${item.currency}${(item.totalAmount || 0).toFixed(2)}`}
                        </ThemedText>
                        {item.membershipCovered ? (
                          <View style={styles.membershipBadge}>
                            <ThemedText style={styles.membershipText}>MEMBER</ThemedText>
                          </View>
                        ) : (
                          <View style={styles.paidBadge}>
                            <ThemedText style={styles.paidText}>PAID</ThemedText>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>

          {selectedSessionId && (
            <View style={styles.detailColumn}>
              <View style={styles.receiptCard}>
                <ThemedText type="subtitle" style={styles.receiptTitle}>Receipt Details</ThemedText>
                
                <View style={styles.receiptDivider} />
                
                {loadingDetail ? (
                  <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />
                ) : sessionDetail ? (
                  <>
                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptLabel}>Location</ThemedText>
                      <View style={styles.receiptValueContainer}>
                         <ThemedText style={styles.receiptValue}>{sessionDetail.lotName || 'Unknown Lot'}</ThemedText>
                      </View>
                    </View>
                    
                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptLabel}>Check-in</ThemedText>
                      <ThemedText style={styles.receiptValue}>
                        {new Date(sessionDetail.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </ThemedText>
                    </View>

                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptLabel}>Check-out</ThemedText>
                      <ThemedText style={styles.receiptValue}>
                        {sessionDetail.endTime ? new Date(sessionDetail.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Ongoing'}
                      </ThemedText>
                    </View>

                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptLabel}>Duration</ThemedText>
                      <ThemedText style={styles.receiptValue}>{sessionDetail.durationMinutes} mins</ThemedText>
                    </View>

                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptLabel}>Payment</ThemedText>
                      <ThemedText style={styles.receiptValue}>{sessionDetail.receipt?.method || 'N/A'}</ThemedText>
                    </View>

                    <View style={styles.receiptDivider} />

                    <View style={styles.receiptRow}>
                      <ThemedText style={styles.receiptTotalLabel}>Total Paid</ThemedText>
                      <ThemedText style={styles.receiptTotalValue}>
                        {sessionDetail.membershipCovered ? '$0.00' : `${sessionDetail.currency}${(sessionDetail.totalAmount || 0).toFixed(2)}`}
                      </ThemedText>
                    </View>

                    <TouchableOpacity style={styles.downloadButton}>
                      <ThemedText style={styles.downloadButtonText}>Download Receipt</ThemedText>
                    </TouchableOpacity>
                  </>
                ) : detailError ? (
                  <ThemedText style={{ textAlign: 'center', color: COLORS.textBody, marginVertical: 20 }}>
                    Could not load details. Tap a session to retry.
                  </ThemedText>
                ) : null}

                <TouchableOpacity 
                  style={styles.closeReceiptButton} 
                  onPress={() => setSelectedSessionId(null)}>
                  <ThemedText style={styles.closeReceiptButtonText}>Close Details</ThemedText>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: COLORS.background,
    gap: 16,
  },
  header: {
    gap: 4,
    marginTop: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: COLORS.textTitle,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  refreshButtonText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  subtitle: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  content: {
    flex: 1,
    gap: 24,
  },
  historyColumn: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 3,
  },
  historyCardSelected: {
    borderColor: COLORS.primary,
  },
  historyMain: {
    flex: 1,
    gap: 6,
  },
  historyTitle: {
    color: COLORS.textTitle,
    fontSize: 16,
  },
  historyDate: {
    color: COLORS.textBody,
    fontSize: 14,
  },
  historySide: {
    alignItems: 'flex-end',
    gap: 6,
  },
  historyAmount: {
    color: COLORS.textTitle,
    fontSize: 16,
    fontWeight: '700',
  },
  membershipBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  membershipText: {
    color: '#065F46',
    fontSize: 10,
    fontWeight: '800',
  },
  paidBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  paidText: {
    color: '#065F46',
    fontSize: 10,
    fontWeight: '800',
  },
  detailColumn: {
    flex: 0,
  },
  receiptCard: {
    padding: 24,
    backgroundColor: COLORS.surface,
    borderRadius: 32, // More rounded for receipts
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 6,
    gap: 16, // Increased gap
  },
  receiptTitle: {
    color: COLORS.textTitle,
    textAlign: 'center',
    marginBottom: 4,
    fontSize: 18,
    fontWeight: '600',
  },
  receiptDivider: {
    height: 1,
    backgroundColor: COLORS.divider,
    marginVertical: 4,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start', // Support multi-line value
  },
  receiptLabel: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  receiptValueContainer: {
    alignItems: 'flex-end'
  },
  receiptValue: {
    color: COLORS.textTitle,
    fontSize: 15,
    fontWeight: '500',
  },
  receiptSubValue: {
    color: COLORS.textBody,
    fontSize: 12,
    marginTop: 2,
  },
  receiptTotalLabel: {
    color: COLORS.textTitle,
    fontSize: 18,
    fontWeight: '600',
  },
  receiptTotalValue: {
    color: COLORS.primary,
    fontSize: 24,
    fontWeight: '700',
  },
  downloadButton: {
    backgroundColor: 'rgba(0,0,0,0.04)',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  downloadButtonText: {
    color: COLORS.textTitle,
    fontWeight: '600',
    fontSize: 15,
  },
  closeReceiptButton: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  closeReceiptButtonText: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: 15,
  }
});
