import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  AvailabilityLevel,
  FloorGroup,
  Lot,
  Slot,
  ZoneAvailability,
  getLotAvailabilityLabel,
  getLotZones,
  groupZonesByFloor,
  isSlotAvailable,
  loadCachedLotZones,
  loadCachedLots,
  persistLotZonesCache,
  persistLotsCache,
  getLots,
} from '@/api/parking';

type LoadState = 'idle' | 'loading' | 'error';

const STALE_MS = 5 * 60 * 1000;

export default function ParkingMapScreen() {
  const { isOnline } = useNetworkStatus();
  const [lots, setLots] = useState<Lot[]>([]);
  const [lotsState, setLotsState] = useState<LoadState>('idle');
  const [lotsError, setLotsError] = useState<string | null>(null);
  const [lotsLastUpdated, setLotsLastUpdated] = useState<Date | null>(null);

  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [zonesByLot, setZonesByLot] = useState<Record<string, FloorGroup[]>>({});
  const [detailState, setDetailState] = useState<LoadState>('idle');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [lotZonesLastUpdated, setLotZonesLastUpdated] = useState<Record<string, Date>>({});

  const selectedLot = useMemo(
    () => lots.find((lot) => lot.lot_id === selectedLotId) ?? null,
    [lots, selectedLotId],
  );

  const loadLots = useCallback(async () => {
    if (!isOnline) {
      setLotsError('Offline – showing cached data.');
      setLotsState('idle');
      return;
    }
    setLotsState('loading');
    setLotsError(null);
    try {
      const data = await getLots();
      setLots(data);
      setLotsLastUpdated(new Date());
      void persistLotsCache(data);
      setLotsState('idle');
      setSelectedLotId((prev) => (prev ? prev : data.length > 0 ? data[0].lot_id : null));
    } catch (error: any) {
      setLotsState('error');
      setLotsError(error?.message ?? 'Failed to load parking lots.');
    }
  }, [isOnline]);

  useEffect(() => {
    let isMounted = true;

    (async () => {
      const cached = await loadCachedLots();
      if (cached && isMounted) {
        setLots(cached.data);
        setLotsLastUpdated(new Date(cached.updatedAt));
        if (cached.data.length > 0) {
          setSelectedLotId((prev) => prev ?? cached.data[0].lot_id);
        }
      }
      if (isMounted) {
        void loadLots();
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [loadLots, isOnline]);

  const loadLotDetail = useCallback(
    async (lotId: string, opts: { force?: boolean } = {}) => {
      const { force = false } = opts;
      if (!force && zonesByLot[lotId]) {
        return;
      }
      setDetailError(null);
      let hasCachedLayout = !!zonesByLot[lotId];
      if (!zonesByLot[lotId]) {
        const cached = await loadCachedLotZones(lotId);
        if (cached) {
          hasCachedLayout = true;
          const groupedCached = groupZonesByFloor(cached.data);
          setZonesByLot((prev) => ({ ...prev, [lotId]: groupedCached }));
          setLotZonesLastUpdated((prev) => ({
            ...prev,
            [lotId]: new Date(cached.updatedAt),
          }));
        }
      }
      if (!isOnline) {
        if (!hasCachedLayout) {
          setDetailState('error');
          setDetailError('Offline – no cached layout for this lot.');
        } else {
          setDetailState('idle');
        }
        return;
      }
      setDetailState('loading');
      try {
        const zones = await getLotZones(lotId);
        const grouped = groupZonesByFloor(zones);
        setZonesByLot((prev) => ({ ...prev, [lotId]: grouped }));
        setLotZonesLastUpdated((prev) => ({
          ...prev,
          [lotId]: new Date(),
        }));
        void persistLotZonesCache(lotId, zones);
        setDetailState('idle');
      } catch (error: any) {
        setDetailState('error');
        setDetailError(error?.message ?? 'Failed to load lot details.');
      }
    },
    [zonesByLot, isOnline],
  );

  const handleSelectLot = useCallback(
    async (lotId: string) => {
      setSelectedLotId(lotId);
      void loadLotDetail(lotId);
    },
    [loadLotDetail],
  );

  const floorsForSelected = selectedLotId ? zonesByLot[selectedLotId] ?? [] : [];
  const selectedLotLastUpdated =
    (selectedLotId && lotZonesLastUpdated[selectedLotId]) || lotsLastUpdated;

  const isStale =
    selectedLotLastUpdated != null &&
    Date.now() - selectedLotLastUpdated.getTime() > STALE_MS;

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title">Parking lots</ThemedText>
        <ThemedText>
          Choose a lot to view its zones, floors, and approximate free/occupied slots.
        </ThemedText>
        <ThemedText style={styles.hint}>
          Availability and map show slot status from sensors; may differ from cars in lot.
        </ThemedText>
        {!isOnline ? (
          <ThemedText style={styles.offlineHint}>Offline – showing cached data.</ThemedText>
        ) : null}
      </View>

      <FlatList
        data={lots}
        keyExtractor={(item) => item.lot_id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.lotList}
        refreshControl={
          <RefreshControl
            refreshing={lotsState === 'loading'}
            onRefresh={() => {
              void loadLots();
            }}
          />
        }
        ListEmptyComponent={
          lotsState === 'loading' ? (
            <View style={styles.emptyState}>
              <ActivityIndicator />
              <ThemedText>Loading lots…</ThemedText>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <ThemedText>No lots available.</ThemedText>
              {lotsError ? <ThemedText>{lotsError}</ThemedText> : null}
              <TouchableOpacity style={styles.retryButton} onPress={() => void loadLots()}>
                <ThemedText style={styles.retryButtonText}>Retry</ThemedText>
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item }) => {
          const selected = item.lot_id === selectedLotId;
          const floorsForLot = zonesByLot[item.lot_id];

          let totalSlots: number | null = null;
          let availableSlots: number | null = null;

          if (floorsForLot) {
            totalSlots = 0;
            availableSlots = 0;
            for (const floor of floorsForLot) {
              for (const z of floor.zones) {
                totalSlots += z.totalSlots;
                availableSlots += z.availableSlots;
              }
            }
          }

          const occupiedRatioOverride =
            totalSlots && totalSlots > 0 && availableSlots != null
              ? (totalSlots - availableSlots) / totalSlots
              : null;

          const availability = getLotAvailabilityLabel(item, occupiedRatioOverride);

          const secondaryText =
            totalSlots && availableSlots != null
              ? `${availableSlots}/${totalSlots} slots free`
              : `${item.ongoing_count}/${item.capacity} in use`;

          return (
            <TouchableOpacity
              style={[styles.lotCard, selected && styles.lotCardSelected]}
              onPress={() => {
                void handleSelectLot(item.lot_id);
              }}>
              <ThemedText type="subtitle">{item.lotName}</ThemedText>
              <ThemedText numberOfLines={1}>{item.address}</ThemedText>
              <View style={styles.lotMetaRow}>
                <View style={[styles.badge, BADGE_STYLE[availability.level]]}>
                  <ThemedText style={styles.badgeText}>{availability.label}</ThemedText>
                </View>
                <ThemedText style={styles.capacityText}>{secondaryText}</ThemedText>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <View style={styles.detailContainer}>
        {selectedLot ? (
          <>
            <View style={styles.detailHeader}>
              <ThemedText type="subtitle">{selectedLot.lotName}</ThemedText>
              <ThemedText>{selectedLot.address}</ThemedText>
              {selectedLotLastUpdated ? (
                <ThemedText style={styles.lastUpdatedText}>
                  Last updated {selectedLotLastUpdated.toLocaleTimeString()}
                  {isStale ? ' • Data may be stale' : ''}
                </ThemedText>
              ) : null}
              <ThemedText style={styles.hint}>Slot status from sensors</ThemedText>
            </View>
            {detailState === 'loading' && !floorsForSelected.length ? (
              <View style={styles.emptyState}>
                <ActivityIndicator />
                <ThemedText>Loading layout…</ThemedText>
              </View>
            ) : detailError && !floorsForSelected.length ? (
              <View style={styles.emptyState}>
                <ThemedText>{detailError}</ThemedText>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => selectedLotId && void loadLotDetail(selectedLotId, { force: true })}>
                  <ThemedText style={styles.retryButtonText}>Retry</ThemedText>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                data={floorsForSelected}
                keyExtractor={(item) => String(item.floor)}
                contentContainerStyle={styles.floorsList}
                refreshControl={
                  <RefreshControl
                    refreshing={detailState === 'loading'}
                    onRefresh={() => {
                      if (selectedLotId) {
                        void loadLotDetail(selectedLotId, { force: true });
                      }
                    }}
                  />
                }
                renderItem={({ item }) => <FloorSection group={item} />}
              />
            )}
          </>
        ) : (
          <View style={styles.emptyState}>
            <ThemedText>Select a lot to view its map.</ThemedText>
          </View>
        )}
      </View>
    </ThemedView>
  );
}

function FloorSection({ group }: { group: FloorGroup }) {
  const title = group.floor === 0 ? 'Ground level' : `Floor ${group.floor}`;
  return (
    <View style={styles.floorSection}>
      <ThemedText type="subtitle">{title}</ThemedText>
      {group.zones.map((z) => (
        <ZoneCard key={z.zone.zone_id ?? z.zone.zoneID ?? z.zone.zoneName} zoneAvailability={z} />
      ))}
    </View>
  );
}

function ZoneCard({ zoneAvailability }: { zoneAvailability: ZoneAvailability }) {
  const { zone, totalSlots, availableSlots } = zoneAvailability;
  const layout = zone.mapLayout;
  return (
    <View style={styles.zoneCard}>
      <View style={styles.zoneHeader}>
        <ThemedText type="defaultSemiBold">{zone.zoneName}</ThemedText>
        <ThemedText>
          {availableSlots}/{totalSlots} free
        </ThemedText>
      </View>
      {layout && layout.row > 0 && layout.column > 0 ? (
        <SlotGrid rows={layout.row} columns={layout.column} slots={layout.slots ?? []} />
      ) : (
        <ThemedText style={styles.zoneFallbackText}>
          Layout not configured yet for this zone.
        </ThemedText>
      )}
    </View>
  );
}

function SlotGrid({ rows, columns, slots }: { rows: number; columns: number; slots: Slot[] }) {
  const grid: (ReturnType<typeof buildCell> | null)[][] = [];

  for (let r = 0; r < rows; r++) {
    grid[r] = [];
    for (let c = 0; c < columns; c++) {
      grid[r][c] = null;
    }
  }

  function buildCell(slot: Slot) {
    const available = isSlotAvailable(slot);
    return { available };
  }

  // Backend uses 1-based row/column; convert to 0-based grid indices.
  for (const slot of slots) {
    const pos = slot.position;
    if (!pos) continue;
    const r = pos.row - 1;
    const c = pos.column - 1;
    if (r < 0 || r >= rows || c < 0 || c >= columns) continue;
    grid[r][c] = buildCell(slot);
  }

  return (
    <View style={styles.gridContainer}>
      {grid.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.gridRow}>
          {row.map((cell, colIndex) => (
            <View
              // eslint-disable-next-line react/no-array-index-key
              key={colIndex}
              style={[
                styles.gridCell,
                cell == null && styles.gridCellEmpty,
                cell?.available === true && styles.gridCellAvailable,
                cell?.available === false && styles.gridCellOccupied,
              ]}
            />
          ))}
        </View>
      ))}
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
  lotList: {
    paddingVertical: 8,
    gap: 12,
  },
  lotCard: {
    width: 220,
    padding: 12,
    marginRight: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 6,
  },
  lotCardSelected: {
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.3)',
  },
  lotMetaRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
  },
  badge_low: {
    backgroundColor: '#DCFCE7',
  },
  badge_medium: {
    backgroundColor: '#FEF9C3',
  },
  badge_high: {
    backgroundColor: '#FFEDD5',
  },
  badge_full: {
    backgroundColor: '#FEE2E2',
  },
  badge_unknown: {
    backgroundColor: '#E5E7EB',
  },
  retryButton: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  capacityText: {
    fontSize: 12,
  },
  detailContainer: {
    flex: 1,
    marginTop: 8,
  },
  detailHeader: {
    marginBottom: 8,
    gap: 2,
  },
  lastUpdatedText: {
    fontSize: 12,
  },
  hint: {
    fontSize: 11,
    opacity: 0.8,
    marginTop: 2,
  },
  offlineHint: {
    fontSize: 12,
    marginTop: 4,
    color: '#B45309',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  floorsList: {
    paddingBottom: 24,
    gap: 12,
  },
  floorSection: {
    marginBottom: 12,
    gap: 8,
  },
  zoneCard: {
    borderRadius: 10,
    padding: 10,
    backgroundColor: 'rgba(0,0,0,0.02)',
    gap: 6,
  },
  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zoneFallbackText: {
    fontSize: 12,
  },
  gridContainer: {
    marginTop: 4,
    gap: 4,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 4,
  },
  gridCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
  },
  gridCellEmpty: {
    opacity: 0.25,
  },
  gridCellAvailable: {
    backgroundColor: '#22C55E',
  },
  gridCellOccupied: {
    backgroundColor: '#EF4444',
  },
});

const BADGE_STYLE: Record<AvailabilityLevel, object> = {
  low: styles.badge_low,
  medium: styles.badge_medium,
  high: styles.badge_high,
  full: styles.badge_full,
  unknown: styles.badge_unknown,
};
