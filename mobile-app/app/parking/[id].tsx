import React, { useState, useEffect } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { getLots, getLotZones, Lot, groupZonesByFloor, FloorGroup } from '@/api/parking';

const { width } = Dimensions.get('window');

const COLORS = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#0F172A',
  textBody: '#64748B',
  border: '#E2E8F0',
};

export default function ParkingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const [lot, setLot] = useState<Lot | null>(null);
  const [floorGroups, setFloorGroups] = useState<FloorGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([getLots(), getLotZones(id)])
      .then(([lots, zones]) => {
        if (mounted) {
          const l = lots.find((x) => String(x.lot_id) === String(id) || x.lot_id === id) || null;
          setLot(l);
          
          const groups = groupZonesByFloor(zones);
          setFloorGroups(groups);
          if (groups.length > 0) {
            setSelectedFloor(groups[0].floor);
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setLoading(false);
          console.error(err);
        }
      });
    return () => { mounted = false; };
  }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!lot) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ThemedText>Parking lot not found.</ThemedText>
          <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
             <ThemedText style={{ color: COLORS.primary }}>Go Back</ThemedText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const activeFloor = floorGroups.find(f => f.floor === selectedFloor);
  const zonesToDisplay = activeFloor ? activeFloor.zones : [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <ThemedView style={styles.container}>

        {/* Top Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <IconSymbol name="chevron.left" size={24} color={COLORS.textTitle} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <ThemedText type="title" style={styles.title} numberOfLines={1}>{lot.lotName}</ThemedText>
            <ThemedText style={styles.subtitle} numberOfLines={1}>{lot.address}</ThemedText>
          </View>
        </View>

        {/* Floor Selector (Horizontal) */}
        <View style={styles.floorSelectorWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.floorSelector}>
            {floorGroups.map((floor) => {
              const isSelected = selectedFloor === floor.floor;
              const totalFree = floor.zones.reduce((sum, z) => sum + z.availableSlots, 0);

              return (
                <TouchableOpacity
                  key={floor.floor}
                  style={[styles.floorTab, isSelected && styles.floorTabSelected]}
                  onPress={() => setSelectedFloor(floor.floor)}
                >
                  <ThemedText style={[styles.floorTabText, isSelected && styles.floorTabTextSelected]}>
                    Floor {floor.floor}
                  </ThemedText>
                  <View style={[styles.floorTabBadge, isSelected && styles.floorTabBadgeSelected]}>
                    <ThemedText style={[styles.floorTabBadgeText, isSelected && styles.floorTabBadgeTextSelected]}>
                      {totalFree}
                    </ThemedText>
                  </View>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        </View>

        {/* Content Area: Map Background & Floating Panel */}
        <View style={styles.contentArea}>

          {/* Map Layer (Background) */}
          <View style={styles.mapContainer}>
            {/* Render Zone Blocks */}
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 20, paddingTop: 100, gap: 16, justifyContent: 'center' }}>
            {zonesToDisplay.map((za) => {
              const zone = za.zone;
              const zId = zone.zone_id || zone.zoneID;
              const isFull = za.availableSlots === 0;
              const bColor = isFull ? '#FEE2E2' : '#E0E7FF';
              const sColor = isFull ? '#EF4444' : '#6366F1';
              return (
              <TouchableOpacity
                key={zId}
                style={[
                  styles.zoneMapBlock,
                  { position: 'relative', width: '45%', minHeight: 120, backgroundColor: bColor, borderColor: sColor },
                ]}
                onPress={() => router.push(`/parking/${id}/zone/${zId}` as any)}
              >
                <IconSymbol name="car.fill" size={24} color={sColor} style={{ marginBottom: 4 }} />
                <ThemedText style={[styles.mapBlockTitle, { color: sColor }]}>{zone.zoneName}</ThemedText>
                <ThemedText style={[styles.mapBlockSubtitle, { color: sColor }]}>
                  {za.availableSlots}/{za.totalSlots}
                </ThemedText>
              </TouchableOpacity>
            )})}
            </View>
          </View>

          {/* Floating Left Panel Layer (Foreground) */}
          <View style={[styles.floatingPanel, !isPanelOpen && styles.floatingPanelCollapsed]}>
            {isPanelOpen ? (
              <View style={{ flex: 1 }}>
                <View style={styles.tableHeader}>
                  <View style={{ flexDirection: 'row', gap: 24 }}>
                    <ThemedText style={styles.tableHeaderText}>Zone</ThemedText>
                    <ThemedText style={styles.tableHeaderText}>Status</ThemedText>
                  </View>
                  <TouchableOpacity onPress={() => setIsPanelOpen(false)} style={styles.closePanelBtn}>
                    <IconSymbol name="chevron.left" size={20} color={COLORS.textBody} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 20 }}>
                  {zonesToDisplay.map(za => {
                    const zone = za.zone;
                    const isFull = za.availableSlots === 0;
                    return (
                      <View key={zone.zone_id || zone.zoneID} style={styles.tableRow}>
                        <View style={{ flex: 1 }}>
                          <ThemedText style={styles.tableRowName}>{zone.zoneName}</ThemedText>
                          <ThemedText style={styles.tableRowType}>Total {za.totalSlots}</ThemedText>
                        </View>
                        <View style={styles.tableRowStatus}>
                          <ThemedText style={[styles.statusFreeCount, isFull && { color: '#EF4444' }]}>
                            {isFull ? 'Full' : `${za.availableSlots} free`}
                          </ThemedText>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            ) : (
              <TouchableOpacity style={styles.openPanelBtn} onPress={() => setIsPanelOpen(true)}>
                <ThemedText style={styles.openPanelBtnText}>Details</ThemedText>
              </TouchableOpacity>
            )}
          </View>

        </View>

      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 16,
    backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border, zIndex: 10
  },
  backButton: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: { color: COLORS.textTitle, fontSize: 20 },
  subtitle: { color: COLORS.textBody, fontSize: 13 },

  // Floor Selector Styles
  floorSelectorWrapper: { backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border, zIndex: 10 },
  floorSelector: { paddingHorizontal: 20, paddingVertical: 12, gap: 12 },
  floorTab: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, backgroundColor: COLORS.background, gap: 8 },
  floorTabSelected: { backgroundColor: COLORS.primary },
  floorTabText: { color: COLORS.textBody, fontWeight: '600', fontSize: 14 },
  floorTabTextSelected: { color: '#FFFFFF' },
  floorTabBadge: { backgroundColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  floorTabBadgeSelected: { backgroundColor: 'rgba(255,255,255,0.2)' },
  floorTabBadgeText: { fontSize: 12, color: COLORS.textTitle, fontWeight: '700' },
  floorTabBadgeTextSelected: { color: '#FFFFFF' },

  // Map Area
  contentArea: { flex: 1, position: 'relative', backgroundColor: '#F1F5F9' },
  mapContainer: { flex: 1, position: 'relative', overflow: 'hidden' },

  zoneMapBlock: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3
  },
  mapBlockTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center' },
  mapBlockSubtitle: { fontSize: 14, textAlign: 'center', marginTop: 4 },

  // Floating Panel
  floatingPanel: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8,
    zIndex: 20
  },
  floatingPanelCollapsed: {
    width: 80,
    height: 40,
    bottom: 'auto',
    padding: 0,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  openPanelBtn: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  openPanelBtnText: { color: COLORS.primary, fontWeight: '500', fontSize: 13 },
  closePanelBtn: { padding: 4 },

  tableHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border, marginBottom: 12 },
  tableHeaderText: { fontSize: 14, fontWeight: '700', color: COLORS.textBody, textTransform: 'uppercase' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tableRowName: { fontSize: 18, fontWeight: '700', color: COLORS.textTitle, marginBottom: 4 },
  tableRowType: { fontSize: 14, color: COLORS.textBody },
  tableRowStatus: { minWidth: 70, alignItems: 'flex-end' },
  statusFreeCount: { fontSize: 17, fontWeight: '600', color: '#10B981' },
});
