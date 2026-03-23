import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { MOCK_LOTS } from './../(tabs)/explore'; // Reuse lots data

const { width } = Dimensions.get('window');

// EXTENDED MOCK DATA
export const MOCK_FLOORS = [
  {
    floor_id: 'f1',
    floorName: '1st Floor',
    zones: [
      {
        zone_id: 'z1',
        zoneName: 'Zone A',
        type: 'Indoor Zone',
        availableSlots: 12,
        totalSlots: 20,
        mapPosition: { top: '5%', left: '20%', width: '45%', height: '35%', backgroundColor: '#E0E7FF', borderColor: '#6366F1' }
      },
      {
        zone_id: 'z2',
        zoneName: 'Zone B',
        type: 'Indoor Zone',
        availableSlots: 0,
        totalSlots: 20,
        mapPosition: { top: '45%', left: '15%', width: '40%', height: '30%', backgroundColor: '#FEE2E2', borderColor: '#EF4444' }
      },
      {
        zone_id: 'z3',
        zoneName: 'Zone C',
        type: 'Outdoor VIP',
        availableSlots: 5,
        totalSlots: 10,
        mapPosition: { top: '35%', right: '5%', width: '30%', height: '50%', backgroundColor: '#ECFCCB', borderColor: '#84CC16' }
      }
    ]
  },
  {
    floor_id: 'f2',
    floorName: '2nd Floor',
    zones: [
      {
        zone_id: 'z4',
        zoneName: 'Zone D',
        type: 'Indoor Zone',
        availableSlots: 18,
        totalSlots: 20,
        mapPosition: { top: '15%', left: '15%', width: '70%', height: '60%', backgroundColor: '#E0E7FF', borderColor: '#6366F1' }
      }
    ]
  }
];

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

  const [selectedFloorId, setSelectedFloorId] = useState<string>(MOCK_FLOORS[0].floor_id);
  const [isPanelOpen, setIsPanelOpen] = useState(true);

  const lot = MOCK_LOTS.find((l) => l.lot_id === id) || MOCK_LOTS[0];
  const activeFloor = MOCK_FLOORS.find(f => f.floor_id === selectedFloorId) || MOCK_FLOORS[0];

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
            {MOCK_FLOORS.map((floor) => {
              const isSelected = selectedFloorId === floor.floor_id;
              // Calculate total free slots across all zones on this floor
              const totalFree = floor.zones.reduce((sum, z) => sum + z.availableSlots, 0);

              return (
                <TouchableOpacity
                  key={floor.floor_id}
                  style={[styles.floorTab, isSelected && styles.floorTabSelected]}
                  onPress={() => setSelectedFloorId(floor.floor_id)}
                >
                  <ThemedText style={[styles.floorTabText, isSelected && styles.floorTabTextSelected]}>
                    {floor.floorName}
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
            {activeFloor.zones.map((zone) => (
              <TouchableOpacity
                key={zone.zone_id}
                style={[
                  styles.zoneMapBlock,
                  zone.mapPosition as any, // Applying injected dynamic styles
                ]}
                onPress={() => router.push(`/parking/${id}/zone/${zone.zone_id}`)}
              >
                <IconSymbol name="car.fill" size={24} color={zone.mapPosition.borderColor} style={{ marginBottom: 4 }} />
                <ThemedText style={[styles.mapBlockTitle, { color: zone.mapPosition.borderColor }]}>{zone.zoneName}</ThemedText>
                <ThemedText style={[styles.mapBlockSubtitle, { color: zone.mapPosition.borderColor }]}>
                  {zone.availableSlots}/{zone.totalSlots}
                </ThemedText>
              </TouchableOpacity>
            ))}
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
                  {activeFloor.zones.map(zone => {
                    const isFull = zone.availableSlots === 0;
                    return (
                      <View key={zone.zone_id} style={styles.tableRow}>
                        <View style={{ flex: 1 }}>
                          <ThemedText style={styles.tableRowName}>{zone.zoneName}</ThemedText>
                          <ThemedText style={styles.tableRowType}>{zone.type}</ThemedText>
                        </View>
                        <View style={styles.tableRowStatus}>
                          <ThemedText style={[styles.statusFreeCount, isFull && { color: '#EF4444' }]}>
                            {isFull ? 'Full' : `${zone.availableSlots} free`}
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
    bottom: 16,
    width: 260,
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

  // Table inside floating panel
  tableHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border, marginBottom: 12 },
  tableHeaderText: { fontSize: 12, fontWeight: '700', color: COLORS.textBody, textTransform: 'uppercase' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tableRowName: { fontSize: 15, fontWeight: '700', color: COLORS.textTitle, marginBottom: 4 },
  tableRowType: { fontSize: 12, color: COLORS.textBody },
  tableRowStatus: { minWidth: 60, alignItems: 'flex-end' },
  statusFreeCount: { fontSize: 14, fontWeight: '600', color: '#10B981' },
});
