import React from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';

// @ts-ignore
import { MOCK_FLOORS } from '../../[id]'; // Inherit floors from parent route

const { width } = Dimensions.get('window');

const COLORS = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  primary: '#6366F1', // Indigo (mimicking Report Problem button)
  textTitle: '#1C1E21',
  textBody: '#94A3B8',
  border: '#E2E8F0',
  entry: '#22C55E', // Green
  exit: '#EF4444', // Red
};

// Simplified top-down car component
const TopDownCar = ({ color }: { color: string }) => (
  <View style={[styles.carContainer, { backgroundColor: color }]}>
    {/* Windshields */}
    <View style={styles.carWindshieldFront} />
    <View style={styles.carWindshieldBack} />
    {/* Roof */}
    <View style={styles.carRoof} />
  </View>
);

// Map rows/columns for the demo Zone map
const MOCK_ZONE_SLOTS = [
  // Left Column (A)
  { id: 'A1', row: 0, col: 0, occupied: true, color: '#EF4444' }, // Red car
  { id: 'A2', row: 1, col: 0, occupied: false },
  { id: 'A3', row: 2, col: 0, occupied: true, color: '#FFFFFF' }, // White car
  { id: 'A4', row: 3, col: 0, occupied: false },

  { id: 'A5', row: 0, col: 1, occupied: false },
  { id: 'A6', row: 1, col: 1, occupied: false },
  { id: 'A7', row: 2, col: 1, occupied: true, color: '#3B82F6' }, // Blue car
  { id: 'A8', row: 3, col: 1, occupied: false },

  // Middle Column (B)
  { id: 'B1', row: 0, col: 2, occupied: false },
  { id: 'B2', row: 1, col: 2, occupied: false },
  { id: 'B3', row: 2, col: 2, occupied: false },
  { id: 'B4', row: 3, col: 2, occupied: true, color: '#FFFFFF' }, 

  { id: 'B5', row: 0, col: 3, occupied: true, color: '#EF4444' }, 
  { id: 'B6', row: 1, col: 3, occupied: false },
  { id: 'B7', row: 2, col: 3, occupied: true, color: '#FFFFFF' }, 
  { id: 'B8', row: 3, col: 3, occupied: false },

  // Right Column (C)
  { id: 'C1', row: 0, col: 4, occupied: true, color: '#FFFFFF' }, 
  { id: 'C2', row: 1, col: 4, occupied: false },
  { id: 'C3', row: 2, col: 4, occupied: true, color: '#EF4444' }, 
  { id: 'C4', row: 3, col: 4, occupied: false },

  { id: 'C5', row: 0, col: 5, occupied: false },
  { id: 'C6', row: 1, col: 5, occupied: false },
  { id: 'C7', row: 2, col: 5, occupied: false },
  { id: 'C8', row: 3, col: 5, occupied: false },
];


export default function ZoneDetailScreen() {
  const { id, zoneId } = useLocalSearchParams<{ id: string, zoneId: string }>();
  const router = useRouter();

  // Find zone info (simplified)
  let activeZone = { zoneName: 'Zone', availableSlots: 12, totalSlots: 24, filled: 12 };
  
  MOCK_FLOORS.forEach((f: any) => {
    const z = f.zones.find((zone: any) => zone.zone_id === zoneId);
    if (z) {
      activeZone = { 
        zoneName: z.zoneName, 
        availableSlots: z.availableSlots, 
        totalSlots: z.totalSlots,
        filled: z.totalSlots - z.availableSlots,
      };
    }
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <ThemedView style={styles.container}>
        
        {/* Header containing Back, Zone Name, Status, and Action */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <IconSymbol name="chevron.left" size={24} color={COLORS.textTitle} />
          </TouchableOpacity>
          <ThemedText style={styles.headerTitle}>{activeZone.zoneName}</ThemedText>

          <View style={{ flex: 1 }} />

          <View style={styles.statusBadge}>
            <ThemedText style={styles.statusText}><ThemedText style={styles.statusCountBold}>{activeZone.filled}</ThemedText> Filled</ThemedText>
            <View style={styles.statusSeparator} />
            <ThemedText style={styles.statusText}><ThemedText style={styles.statusCountBold}>{activeZone.availableSlots}</ThemedText> Empty</ThemedText>
          </View>

          <TouchableOpacity style={styles.reportButton}>
            <ThemedText style={styles.reportButtonText}>Report Problem</ThemedText>
          </TouchableOpacity>
        </View>

        {/* Zoomable Map Area */}
        <ScrollView horizontal bounces={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <ScrollView bounces={false} style={{ flex: 1 }} contentContainerStyle={styles.mapCanvas}>
            
            {/* Entry / Exit Markers */}
            <View style={[styles.doorMarker, { top: 40, right: -4, backgroundColor: COLORS.entry }]} >
               <ThemedText style={[styles.doorMarkerText, { color: COLORS.entry, right: 16 }]}>
                 E{'\n'}N{'\n'}T{'\n'}R{'\n'}Y
               </ThemedText>
            </View>
            <View style={[styles.doorMarker, { bottom: 40, right: -4, backgroundColor: COLORS.exit }]} >
               <ThemedText style={[styles.doorMarkerText, { color: COLORS.exit, right: 16 }]}>
                 E{'\n'}X{'\n'}I{'\n'}T
               </ThemedText>
            </View>

            {/* Grid Rendering */}
            <View style={styles.gridLaneLayout}>
              {/* Combine columns in pairs to create blocks of slots separated by driving lanes */}
              {[0, 2, 4].map(blockStartCol => (
                <View key={blockStartCol} style={styles.parkingBlock}>
                  {/* Driver Lane Arrow (Top) */}
                  <View style={styles.arrowContainer}>
                     <IconSymbol name="arrow.left" size={32} color="#F1F5F9" />
                  </View>

                  <View style={styles.slotsPair}>
                    <View style={styles.slotsCol}>
                      {MOCK_ZONE_SLOTS.filter(s => s.col === blockStartCol).map(slot => (
                         <View key={slot.id} style={styles.slot}>
                           {slot.occupied ? (
                              <View style={[styles.carWrapper, { transform: [{ rotate: '180deg' }] }]}>
                                <TopDownCar color={slot.color!} />
                              </View>
                           ) : (
                              <ThemedText style={styles.slotId}>{slot.id}</ThemedText>
                           )}
                         </View>
                      ))}
                    </View>
                    <View style={styles.slotsCol}>
                      {MOCK_ZONE_SLOTS.filter(s => s.col === blockStartCol + 1).map(slot => (
                         <View key={slot.id} style={styles.slot}>
                           {slot.occupied ? (
                              <View style={[styles.carWrapper, { transform: [{ rotate: '0deg' }] }]}>
                                <TopDownCar color={slot.color!} />
                              </View>
                           ) : (
                              <ThemedText style={styles.slotId}>{slot.id}</ThemedText>
                           )}
                         </View>
                      ))}
                    </View>
                  </View>

                  {/* Driver Lane Arrow (Bottom) */}
                  <View style={styles.arrowContainer}>
                     <IconSymbol name="arrow.left.and.right" size={32} color="#F1F5F9" />
                  </View>
                </View>
              ))}
            </View>

          </ScrollView>
        </ScrollView>
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },

  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 8,
    backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border, zIndex: 10
  },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textTitle, flexShrink: 1 },
  
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, gap: 8, borderWidth: 1, borderColor: COLORS.border
  },
  statusText: { fontSize: 12, color: COLORS.textBody, fontWeight: '500' },
  statusCountBold: { color: COLORS.textTitle, fontWeight: '700' },
  statusSeparator: { width: 1, height: 14, backgroundColor: COLORS.border },

  reportButton: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4 },
  reportButtonText: { color: '#FFF', fontWeight: '600', fontSize: 12 },

  // Map area
  mapCanvas: { padding: 40, minWidth: width * 1.5, alignItems: 'center' },
  
  doorMarker: { position: 'absolute', width: 8, height: 100, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  doorMarkerText: { position: 'absolute', fontWeight: 'bold', fontSize: 13, textAlign: 'center', lineHeight: 20 },

  gridLaneLayout: { flexDirection: 'row', gap: 60, alignItems: 'center' },
  
  parkingBlock: { gap: 24, alignItems: 'center' },
  arrowContainer: { paddingVertical: 8, opacity: 0.6 },
  
  slotsPair: { flexDirection: 'row', borderWidth: 2, borderColor: '#F1F5F9', borderRadius: 4 },
  slotsCol: { flexDirection: 'column' },
  
  slot: {
    width: 60, height: 40,
    borderWidth: 1, borderColor: '#F1F5F9',
    alignItems: 'center', justifyContent: 'center',
    position: 'relative'
  },
  slotId: { fontSize: 13, color: '#CBD5E1', fontWeight: 'bold' },

  // Cars
  carWrapper: { position: 'absolute', zIndex: 5 },
  carContainer: {
    width: 48, height: 26, borderRadius: 6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 3, elevation: 4,
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)'
  },
  carWindshieldFront: { width: 4, height: 22, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 2 },
  carWindshieldBack: { width: 3, height: 20, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 2 },
  carRoof: { position: 'absolute', left: 12, top: 4, width: 24, height: 18, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 4 },
});
