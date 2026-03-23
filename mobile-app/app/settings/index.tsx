import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { useAuth } from '@/hooks/useAuth';

export default function SettingsIndexScreen() {
  const { user } = useAuth();
  const router = useRouter();

  const name = user?.profile?.full_name ?? user?.user_name ?? 'User';
  const email = user?.profile?.email ?? '—';

  return (
    <ThemedView style={styles.container}>
      <View style={styles.section}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Account
        </ThemedText>
        <Pressable
          style={styles.row}
          onPress={() => router.push('/settings/profile')}
          accessibilityRole="button"
        >
          <ThemedText style={styles.rowLabel}>Profile</ThemedText>
          <ThemedText style={styles.rowValue} numberOfLines={1}>
            {name}
          </ThemedText>
          <ThemedText type="link">Edit</ThemedText>
        </Pressable>
        <View style={styles.row}>
          <ThemedText style={styles.rowLabel}>Email</ThemedText>
          <ThemedText style={styles.rowValue} numberOfLines={1}>
            {email}
          </ThemedText>
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          App
        </ThemedText>
        <Pressable
          style={styles.row}
          onPress={() => router.push('/settings/app')}
          accessibilityRole="button"
        >
          <ThemedText style={styles.rowLabel}>Theme, language & notifications</ThemedText>
          <ThemedText type="link">Open</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 0,
    gap: 8,
  },
  rowLabel: {
    flex: 1,
  },
  rowValue: {
    flex: 1,
    opacity: 0.8,
  },
});
