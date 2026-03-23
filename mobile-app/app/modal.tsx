import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  divider: 'rgba(0,0,0,0.05)',
  gold: '#EAB308',
};

export default function ModalScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background }}>
      <ThemedView style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Current Plan */}
        <View style={styles.sectionHeader}>
          <ThemedText type="title" style={styles.heading}>Membership</ThemedText>
          <ThemedText style={styles.subheading}>Manage your current plan</ThemedText>
        </View>

        <View style={styles.activePlanCard}>
          <View style={styles.activePlanHeader}>
            <View>
              <ThemedText style={styles.activePlanLabel}>ACCOUNT TYPE</ThemedText>
              <ThemedText type="subtitle" style={styles.activePlanTitle}>Member</ThemedText>
            </View>
            <IconSymbol name="person.crop.circle.fill" size={32} color={COLORS.primary} />
          </View>
          
          <View style={styles.activePlanDetails}>
            <View style={styles.detailRow}>
              <ThemedText style={styles.detailLabel}>Status</ThemedText>
              <ThemedText style={styles.detailActive}>Active</ThemedText>
            </View>
            <View style={styles.detailRow}>
              <ThemedText style={styles.detailLabel}>Joined</ThemedText>
              <ThemedText style={styles.detailValue}>Sep 15, 2023</ThemedText>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* Close Button pinned to bottom */}
      <View style={styles.footer}>
         <TouchableOpacity style={styles.closeButton} onPress={() => router.back()}>
           <ThemedText style={styles.closeButtonText}>Done</ThemedText>
         </TouchableOpacity>
      </View>
    </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
  },
  sectionHeader: {
    marginBottom: 16,
    gap: 4,
  },
  heading: {
    color: COLORS.textTitle,
    fontSize: 24,
  },
  subheading: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  activePlanCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 4,
    gap: 20,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.2)',
  },
  activePlanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  activePlanLabel: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  activePlanTitle: {
    color: COLORS.textTitle,
    fontSize: 22,
  },
  activePlanDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  detailValue: {
    color: COLORS.textTitle,
    fontSize: 15,
    fontWeight: '600',
  },
  detailActive: {
    color: '#10B981', // green
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    padding: 24,
    paddingBottom: 32,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  closeButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  }
});
