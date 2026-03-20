import React, { useState } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { getLots, Lot, getLotAvailabilityLabel } from '@/api/parking';

const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  inputBg: '#F8F9FA',
  inputBorder: '#E5E7EB',
};

// --- MOCK DATA ---
export const MOCK_LOTS = [
  { lot_id: '1', lotName: 'CityCenter Parking', address: '123 Main St, District 1', capacity: 100, ongoing_count: 85, level: 'high', label: 'Busy' },
  { lot_id: '2', lotName: 'Metro Hub Space', address: 'Station 4, District 2', capacity: 200, ongoing_count: 40, level: 'low', label: 'Plenty of space' },
  { lot_id: '3', lotName: 'Riverside Park', address: '9 River Blvd', capacity: 50, ongoing_count: 50, level: 'full', label: 'Full' },
  { lot_id: '4', lotName: 'Airport Terminal 1', address: 'Terminal 1 Arrivals', capacity: 300, ongoing_count: 150, level: 'medium', label: 'Moderate' },
  { lot_id: '5', lotName: 'Grand Mall Parking', address: '45 Retail Ave', capacity: 500, ongoing_count: 490, level: 'high', label: 'Almost Full' },
];

export default function ExploreScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    let mounted = true;
    getLots()
      .then((data) => {
        if (mounted) {
          setLots(data);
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
  }, []);

  const filteredLots = lots.filter((lot) => 
    lot.lotName.toLowerCase().includes(searchQuery.toLowerCase()) || 
    lot.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemedView style={styles.container}>
        <View style={styles.header}>
          <ThemedText type="title" style={styles.title}>Explore</ThemedText>
          <ThemedText style={styles.subtitle}>
            Find parking lots and view available slots in real-time.
          </ThemedText>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <IconSymbol name="magnifyingglass" size={20} color={COLORS.textBody} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search parking lots or addresses..."
            placeholderTextColor={COLORS.textBody}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredLots}
            keyExtractor={(item) => item.lot_id}
            contentContainerStyle={styles.lotList}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const availability = getLotAvailabilityLabel(item);
              return (
              <TouchableOpacity
                style={styles.lotCard}
                onPress={() => router.push(`/parking/${item.lot_id}` as any)}>
              <View style={styles.lotCardHeader}>
                <View>
                  <ThemedText type="subtitle" style={styles.lotCardTitle}>{item.lotName}</ThemedText>
                  <ThemedText style={styles.lotCardAddress} numberOfLines={1}>{item.address}</ThemedText>
                </View>
                <IconSymbol name="chevron.right" size={20} color={COLORS.textBody} />
              </View>
                <View style={styles.lotMetaRow}>
                  <View style={[styles.badge, (styles as any)[`badge_${availability.level}`]]}>
                    <ThemedText style={[styles.badgeText, (styles as any)[`badgeText_${availability.level}`]]}>{availability.label}</ThemedText>
                  </View>
                  <ThemedText style={styles.capacityText}>
                    {item.capacity - (item.ongoing_count || 0)} free
                  </ThemedText>
                </View>
              </TouchableOpacity>
            )}}
          />
        )}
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
    paddingBottom: 0,
    backgroundColor: COLORS.background,
    gap: 16,
  },
  header: {
    gap: 4,
    marginTop: 8,
  },
  title: {
    color: COLORS.textTitle,
  },
  subtitle: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    fontSize: 15,
    color: COLORS.textTitle,
  },
  lotList: {
    gap: 16,
    paddingBottom: 40, 
  },
  lotCard: {
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 3,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: 12,
  },
  lotCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lotCardTitle: {
    color: COLORS.textTitle,
    fontSize: 18,
  },
  lotCardAddress: {
    color: COLORS.textBody,
    fontSize: 14,
    marginTop: 2,
  },
  lotMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.inputBorder,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  badge_low: { backgroundColor: '#DCFCE7' },
  badgeText_low: { color: '#166534' },
  badge_medium: { backgroundColor: '#FEF9C3' },
  badgeText_medium: { color: '#854D0E' },
  badge_high: { backgroundColor: '#FFEDD5' },
  badgeText_high: { color: '#9A3412' },
  badge_full: { backgroundColor: '#FEE2E2' },
  badgeText_full: { color: '#991B1B' },
  capacityText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textTitle,
  },
});
