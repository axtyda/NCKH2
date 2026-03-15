import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import {
  getUserSessions,
  getSessionById,
  loadCachedSessions,
  persistSessionsCache,
  type MobileSessionDetail,
  type MobileSessionSummary,
} from '@/api/parking';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { formatAmount, formatDateTime } from '@/utils/formatting';

type LoadState = 'idle' | 'loading' | 'error';

export default function HistoryListScreen() {
  const { width } = useWindowDimensions();
  const isWideLayout = width >= 768;

  const [sessions, setSessions] = useState<MobileSessionSummary[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [membershipGated, setMembershipGated] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'complete' | 'ongoing'>('complete');

  const [selectedSession, setSelectedSession] = useState<MobileSessionDetail | null>(null);
  const [detailState, setDetailState] = useState<LoadState>('idle');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [sessionsLastUpdated, setSessionsLastUpdated] = useState<Date | null>(null);
  const isLoadingRef = useRef(false);

  const loadPage = useCallback(
    async (pageToLoad: number, opts: { reset?: boolean } = {}) => {
      const { reset = false } = opts;
      if (isLoadingRef.current && !reset) return;

      isLoadingRef.current = true;
      setLoadState('loading');
      setError(null);

      try {
        const res = await getUserSessions({ status: statusFilter, page: pageToLoad, limit: 10 });
        setSessions((prev) => (reset ? res.data : [...prev, ...res.data]));
        setPage(pageToLoad);
        const { current_page, total_pages } = res.pagination;
        setHasMore(current_page < total_pages);
        setLoadState('idle');
        if (reset && statusFilter === 'complete' && pageToLoad === 1) {
          setSessionsLastUpdated(new Date());
          void persistSessionsCache({ data: res.data, pagination: res.pagination });
        }
      } catch (err: any) {
        setLoadState('error');
        const status = err?.status;
        const code = err?.body?.code;
        if (status === 403 && code === 'MEMBERSHIP_REQUIRED_FOR_HISTORY') {
          setMembershipGated(true);
          setError(
            'History and receipts are available only after your first membership purchase and RFID card issuance.',
          );
        } else {
          setMembershipGated(false);
          setError(err?.message ?? 'Failed to load history.');
        }
      }
      isLoadingRef.current = false;
    },
    [statusFilter],
  );

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const cached = await loadCachedSessions();
      if (cached && isMounted && statusFilter === 'complete') {
        setSessions(cached.data.data);
        const { current_page, total_pages } = cached.data.pagination;
        setPage(current_page);
        setHasMore(current_page < total_pages);
        setSessionsLastUpdated(new Date(cached.updatedAt));
      }
      if (isMounted) {
        void loadPage(1, { reset: true });
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [statusFilter, loadPage]);

  const handleRefresh = () => {
    void loadPage(1, { reset: true });
  };

  const handleLoadMore = () => {
    if (!hasMore || isLoadingRef.current || loadState === 'error') {
      return;
    }
    void loadPage(page + 1);
  };

  const handleSelectSession = async (sessionId: string) => {
    setDetailState('loading');
    setDetailError(null);
    try {
      const detail = await getSessionById(sessionId);
      setSelectedSession(detail);
      setDetailState('idle');
    } catch (err: any) {
      setDetailState('error');
      setDetailError(err?.message ?? 'Failed to load receipt.');
    }
  };

  const renderItem = ({ item }: { item: MobileSessionSummary }) => {
    const title = item.lotName ?? item.lotId;
    const statusLabel = item.membershipCovered
      ? 'Covered by membership'
      : formatAmount(item.totalAmount, item.currency);

    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => {
          void handleSelectSession(item.id);
        }}>
        <View style={styles.rowMain}>
          <ThemedText type="defaultSemiBold">{title}</ThemedText>
          <ThemedText numberOfLines={1}>{formatDateTime(item.startTime)}</ThemedText>
        </View>
        <View style={styles.rowSide}>
          <ThemedText>{statusLabel}</ThemedText>
        </View>
      </TouchableOpacity>
    );
  };

  const listEmpty =
    loadState === 'loading' ? (
      <View style={styles.emptyState}>
        <ActivityIndicator />
        <ThemedText>Loading history…</ThemedText>
      </View>
    ) : membershipGated ? (
      <View style={styles.emptyState}>
        <ThemedText>{error}</ThemedText>
      </View>
    ) : (
      <View style={styles.emptyState}>
        <ThemedText>No completed sessions yet.</ThemedText>
        {error ? <ThemedText>{error}</ThemedText> : null}
      </View>
    );

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title">History & receipts</ThemedText>
        <ThemedText>Past completed sessions for your membership card.</ThemedText>
        {sessionsLastUpdated ? (
          <ThemedText style={styles.lastUpdated}>
            Last updated: {formatDateTime(sessionsLastUpdated.toISOString())}
          </ThemedText>
        ) : null}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, statusFilter === 'complete' && styles.filterChipActive]}
            onPress={() => setStatusFilter('complete')}>
            <ThemedText>Completed</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, statusFilter === 'ongoing' && styles.filterChipActive]}
            onPress={() => setStatusFilter('ongoing')}>
            <ThemedText>Ongoing</ThemedText>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.content, isWideLayout ? styles.contentWide : styles.contentStacked]}>
        <View style={styles.historyColumn}>
          {membershipGated ? (
            <View style={styles.emptyState}>
              <ThemedText>{error}</ThemedText>
            </View>
          ) : (
            <FlatList
              data={sessions}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              refreshControl={
                <RefreshControl refreshing={loadState === 'loading'} onRefresh={handleRefresh} />
              }
              ListEmptyComponent={listEmpty}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
            />
          )}
        </View>

        <View style={styles.detailColumn}>
          {selectedSession ? (
            detailState === 'loading' ? (
              <View style={styles.emptyState}>
                <ActivityIndicator />
                <ThemedText>Loading receipt…</ThemedText>
              </View>
            ) : detailState === 'error' ? (
              <View style={styles.emptyState}>
                <ThemedText>{detailError ?? 'Failed to load receipt.'}</ThemedText>
              </View>
            ) : (
              <ReceiptDetail session={selectedSession} />
            )
          ) : (
            <View style={styles.emptyState}>
              <ThemedText>Select a session to view its receipt.</ThemedText>
            </View>
          )}
        </View>
      </View>
    </ThemedView>
  );
}

function ReceiptDetail({ session }: { session: MobileSessionDetail }) {
  return (
    <View style={styles.receiptCard}>
      <ThemedText type="subtitle">Receipt details</ThemedText>
      <ThemedText>{session.lotName ?? session.lotId}</ThemedText>
      <ThemedText>{formatDateTime(session.startTime)}</ThemedText>
      <ThemedText>Duration: {session.durationMinutes} minutes</ThemedText>
      <ThemedText>
        Total:{' '}
        {session.membershipCovered
          ? 'Covered by membership'
          : formatAmount(session.totalAmount, session.currency)}
      </ThemedText>
      <ThemedText>Rate: {session.rateLabel}</ThemedText>
      <ThemedText>
        List price: {formatAmount(session.receipt.listPrice, session.currency)}
      </ThemedText>
      <ThemedText>
        Discount: {formatAmount(session.receipt.discountAmount, session.currency)}
      </ThemedText>
      {session.receipt.method ? (
        <ThemedText>Method: {session.receipt.method}</ThemedText>
      ) : null}
      {session.receipt.transactionId ? (
        <ThemedText>Transaction ID: {session.receipt.transactionId}</ThemedText>
      ) : null}
      <ThemedText>
        Issued at: {formatDateTime(session.receipt.createdAt)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  header: {
    gap: 4,
  },
  lastUpdated: {
    fontSize: 12,
    opacity: 0.8,
    marginTop: 2,
  },
  filterRow: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  filterChipActive: {
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  content: {
    flex: 1,
    gap: 12,
  },
  contentWide: {
    flexDirection: 'row',
  },
  contentStacked: {
    flexDirection: 'column',
  },
  historyColumn: {
    flex: 1,
  },
  detailColumn: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(0,0,0,0.1)',
    gap: 8,
  },
  rowMain: {
    flex: 1,
    gap: 2,
  },
  rowSide: {
    alignItems: 'flex-end',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  receiptCard: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 4,
  },
});
