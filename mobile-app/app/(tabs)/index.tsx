import { StyleSheet, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';

// Color Palette from DESIGN_GUIDELINE.md
const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
};

export default function HomeScreen() {
  // Mock User Data
  const name = 'Alex';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <ThemedView style={styles.container}>
          <View style={styles.header}>
            <ThemedText type="title" style={styles.greeting}>
              Welcome, {name} 👋
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              Ready to find a parking spot today?
            </ThemedText>
          </View>

          {/* Quick Actions / Tips Card (Mock) */}
          <View style={styles.card}>
            <ThemedText type="subtitle" style={styles.cardTitle}>
              Quick Tips
            </ThemedText>
            <View style={styles.bulletList}>
              <ThemedText style={styles.bulletItem}>
                • Explore nearby lots using the Explore tab.
              </ThemedText>
              <ThemedText style={styles.bulletItem}>
                • View your past receipts in History.
              </ThemedText>
              <ThemedText style={styles.bulletItem}>
                • Manage your profile in the Account tab.
              </ThemedText>
            </View>
          </View>

          {/* Active Session Card (Mock) */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <ThemedText type="subtitle" style={styles.cardTitle}>
                Active Session
              </ThemedText>
              <View style={styles.badge}>
                <ThemedText style={styles.badgeText}>Ongoing</ThemedText>
              </View>
            </View>
            <ThemedText style={styles.cardBodyText}>
              CityCenter Lot - Floor 2, Slot 14
            </ThemedText>
            <ThemedText style={styles.cardSubText}>
              Duration: 1h 15m
            </ThemedText>
          </View>
        </ThemedView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContainer: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: COLORS.background,
    gap: 24,
  },
  header: {
    gap: 4,
    marginTop: 16,
    marginBottom: 8,
  },
  greeting: {
    color: COLORS.textTitle,
  },
  subtitle: {
    color: COLORS.textBody,
    fontSize: 16,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 4,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    color: COLORS.textTitle,
    fontSize: 18,
  },
  badge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  badgeText: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '600',
  },
  cardBodyText: {
    color: COLORS.textTitle,
    fontSize: 16,
    fontWeight: '500',
  },
  cardSubText: {
    color: COLORS.textBody,
    fontSize: 14,
  },
  bulletList: {
    gap: 8,
    marginTop: 4,
  },
  bulletItem: {
    color: COLORS.textBody,
    fontSize: 15,
    lineHeight: 22,
  },
});
