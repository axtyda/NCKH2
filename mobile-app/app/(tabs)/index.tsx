import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';

export default function HomeScreen() {
  const { user } = useAuth();
  const name = user?.profile?.full_name ?? user?.user_name ?? 'there';

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title">Welcome, {name} 👋</ThemedText>
        <ThemedText>
          This is your parking companion app. In future updates, this screen will show your active
          session, membership, and quick actions.
        </ThemedText>
      </View>

      <View style={styles.section}>
        <ThemedText type="subtitle">What you can do now</ThemedText>
        <ThemedText>- Register and sign in securely.</ThemedText>
        <ThemedText>
          - Stay signed in between app launches with secure token storage.
        </ThemedText>
        <ThemedText>
          - Use the Account tab to view your profile and sign out.
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    gap: 24,
  },
  header: {
    gap: 12,
  },
  section: {
    gap: 8,
  },
});
