import { StyleSheet, View } from 'react-native';
import { Link, useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';

export default function AccountScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const email = user?.profile?.email ?? 'Unknown email';
  const name = user?.profile?.full_name ?? user?.user_name ?? 'User';
  const membershipStatus =
    (user?.membership_plan as any)?.status === 'yes' ? 'Active' : 'None';

  const handleLogoutPress = async () => {
    await logout();
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.card}>
        <ThemedText type="title" style={styles.heading}>
          Account
        </ThemedText>
        <ThemedText type="subtitle">{name}</ThemedText>
        <ThemedText>{email}</ThemedText>
        <ThemedText style={styles.membershipLabel}>
          Membership: {membershipStatus}
        </ThemedText>
        <ThemedText
          type="link"
          style={styles.manageLink}
          onPress={() => router.push('/membership/overview')}>
          Manage membership
        </ThemedText>
      </View>

      <View style={styles.section}>
        <ThemedText
          type="link"
          style={styles.manageLink}
          onPress={() => router.push('/settings')}>
          Settings (profile, app preferences)
        </ThemedText>
      </View>

      <View style={styles.section}>
        <ThemedText type="subtitle">Sessions & history</ThemedText>
        <ThemedText>
          In future versions, this screen will show your parking history, receipts, and membership
          details.
        </ThemedText>
      </View>

      <View style={styles.section}>
        <ThemedText type="subtitle">Sign out</ThemedText>
        <ThemedText onPress={handleLogoutPress} style={styles.logoutLink} type="link">
          Sign out of this device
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
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.04)',
    gap: 4,
  },
  heading: {
    marginBottom: 4,
  },
  section: {
    gap: 8,
  },
  logoutLink: {
    marginTop: 4,
  },
  membershipLabel: {
    marginTop: 8,
  },
  manageLink: {
    marginTop: 4,
  },
});

