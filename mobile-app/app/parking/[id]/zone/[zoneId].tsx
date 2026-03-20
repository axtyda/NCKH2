import React, { useState, useEffect } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { getLotZones, Zone, isSlotAvailable, Slot } from '@/api/parking';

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

export default function ZoneDetailScreen() {
  const { id, zoneId } = useLocalSearchParams<{ id: string, zoneId: string }>();
  const router = useRouter();

  const [zone, setZone] = useState<Zone | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    getLotZones(id)
      .then((zones) => {
        if (mounted) {
          const z = zones.find(x => String(x.zone_id || x.zoneID) === String(zoneId));
          setZone(z || null);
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
  }, [id, zoneId]);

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

  if (!zone) {
    return (
      <SafeAreaView style={styles.safeArea}>
         <Stack.Screen options={{ headerShown: false }} />
         <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
           <ThemedText>Zone not found.</ThemedText>
           <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
             <ThemedText style={{ color: COLORS.primary }}>Go Back</ThemedText>
           </TouchableOpacity>
         </View>
      </SafeAreaView>
    );
  }

  const mapLayout = zone.mapLayout;
  const slots = mapLayout?.slots || [];
  const totalSlots = slots.length;
  const availableSlots = slots.filter(isSlotAvailable).length;
  const filled = totalSlots - availableSlots;

  const totalRows = mapLayout?.row || 1;
  const totalCols = mapLayout?.column || 1;

  // Build grid
  const grid: (Slot | null)[][] = Array.from({ length: totalRows }, () => Array(totalCols).fill(null));
  
  slots.forEach(slot => {
     const r = slot.position?.row;
     const c = slot.position?.column;
     if (r != null && c != null && r >= 1 && r <= totalRows && c >= 1 && c <= totalCols) {
        // Backend position is 1-based, we use 0-based for array
        grid[r - 1][c - 1] = slot;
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
          <ThemedText style={styles.headerTitle}>{zone.zoneName}</ThemedText>

          <View style={{ flex: 1 }} />

          <View style={styles.statusBadge}>
            <ThemedText style={styles.statusText}><ThemedText style={styles.statusCountBold}>{filled}</ThemedText> Filled</ThemedText>
            <View style={styles.statusSeparator} />
            <ThemedText style={styles.statusText}><ThemedText style={styles.statusCountBold}>{availableSlots}</ThemedText> Empty</ThemedText>
          </View>

          <TouchableOpacity style={styles.reportButton}>
            <ThemedText style={styles.reportButtonText}>Report</ThemedText>
          </TouchableOpacity>
        </View>

        {/* Zoomable Map Area */}
        <ScrollView horizontal bounces={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <ScrollView bounces={false} style={{ flex: 1 }} contentContainerStyle={styles.mapCanvas}>
            
            {/* Grid Rendering */}
            <View style={styles.gridLaneLayout}>
              {Array.from({ length: totalCols }).map((_, colIndex) => (
                 <View key={`col-${colIndex}`} style={styles.slotsCol}>
                    {Array.from({ length: totalRows }).map((_, rowIndex) => {
                       const slot = grid[rowIndex][colIndex];
                       if (!slot) {
                          // Render empty driving lane space
                          return <View key={`empty-${rowIndex}-${colIndex}`} style={[styles.slot, { borderWidth: 0 }]} />
                       }

                       const occupied = !isSlotAvailable(slot);
                       return (
                          <View key={slot.slot_id || slot.slotID || `${rowIndex}-${colIndex}`} style={styles.slot}>
                            {occupied ? (
                               <View style={[styles.carWrapper, { transform: [{ rotate: '90deg' }] }]}>
                                 <TopDownCar color={slot.status === 'reserved' ? '#FBBF24' : '#EF4444'} />
                               </View>
                            ) : (
                               <ThemedText style={styles.slotId}>{slot.slotNumber}</ThemedText>
                            )}
                          </View>
                       );
                    })}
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
  
  gridLaneLayout: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  
  slotsCol: { flexDirection: 'column', gap: 8 },
  
  slot: {
    width: 80, height: 56,
    borderWidth: 2, borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F0FDF4',
    alignItems: 'center', justifyContent: 'center',
    position: 'relative'
  },
  slotId: { fontSize: 16, color: '#94A3B8', fontWeight: '700' },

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
