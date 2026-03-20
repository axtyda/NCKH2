import React from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Link } from 'expo-router';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useAuth } from '@/hooks/useAuth';

const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  danger: '#EF4444',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  divider: 'rgba(0,0,0,0.05)',
};

export default function AccountScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleLogoutPress = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <ThemedView style={styles.container}>
          <View style={styles.header}>
            <ThemedText type="title" style={styles.heading}>Account</ThemedText>
            <ThemedText style={styles.subheading}>Manage your profile and settings</ThemedText>
          </View>

          {/* Profile Card */}
          <Link href="/settings/profile" asChild>
            <TouchableOpacity style={styles.profileCard}>
              <View style={styles.avatarPlaceholder}>
                <ThemedText style={styles.avatarText}>
                  {(user?.profile?.full_name?.charAt(0) || user?.user_name?.charAt(0) || 'U').toUpperCase()}
                </ThemedText>
              </View>
              <View style={styles.profileInfo}>
                <ThemedText type="subtitle" style={styles.profileName}>
                  {user?.profile?.full_name || user?.user_name || 'User'}
                </ThemedText>
                <ThemedText style={styles.profileEmail}>
                  {user?.profile?.email || ''}
                </ThemedText>
              </View>
            </TouchableOpacity>
          </Link>

          {/* Settings Section */}
          <View style={styles.section}>
            <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Preferences</ThemedText>
            <View style={styles.menuCard}>
              <Link href="/membership/overview" asChild>
                <MenuItem icon="star.fill" title="Memberships" />
              </Link>
              <View style={styles.divider} />
              <Link href="/membership/wallet" asChild>
                <MenuItem icon="creditcard.fill" title="Payment Methods" />
              </Link>
              <View style={styles.divider} />
              <MenuItem icon="lock.fill" title="Privacy & Security" />
            </View>
          </View>

          <View style={styles.section}>
            <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Support</ThemedText>
            <View style={styles.menuCard}>
              <MenuItem icon="questionmark.circle.fill" title="Help Center" />
              <View style={styles.divider} />
              <MenuItem icon="doc.text.fill" title="Terms of Service" />
            </View>
          </View>

          {/* Logout Button */}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogoutPress}>
            <IconSymbol name="rectangle.portrait.and.arrow.right" size={20} color={COLORS.danger} />
            <ThemedText style={styles.logoutText}>Sign Out</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuItem({ icon, title, onPress }: { icon: any; title: string; onPress?: () => void }) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <View style={styles.menuItemLeft}>
        <IconSymbol name={icon} size={22} color={COLORS.primary} />
        <ThemedText style={styles.menuItemText}>{title}</ThemedText>
      </View>
      <IconSymbol name="chevron.right" size={20} color={COLORS.textBody} />
    </TouchableOpacity>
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
    marginTop: 8,
  },
  heading: {
    color: COLORS.textTitle,
  },
  subheading: {
    color: COLORS.textBody,
    fontSize: 15,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 4,
    gap: 16,
  },
  avatarPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.primary,
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    color: COLORS.textTitle,
    fontSize: 20,
  },
  profileEmail: {
    color: COLORS.textBody,
    fontSize: 14,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.textTitle,
    fontSize: 18,
    marginLeft: 4,
  },
  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 3,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  menuItemText: {
    color: COLORS.textTitle,
    fontSize: 16,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: '#FEF2F2',
    borderRadius: 24,
    gap: 8,
    marginTop: 8,
  },
  logoutText: {
    color: COLORS.danger,
    fontSize: 16,
    fontWeight: '600',
  },
});
