import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { useLocalSettingsContext } from '@/contexts/LocalSettingsContext';
import { useAuth } from '@/hooks/useAuth';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  getUserProfile,
  loadCachedUserProfile,
  persistUserProfileCache,
  updateUserProfile,
  type UserPreferences,
} from '@/api/user';
import type { ThemeSetting } from '@/lib/localSettings';

const THEME_OPTIONS: { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function AppSettingsScreen() {
  const { user, refreshUser } = useAuth();
  const { isOnline } = useNetworkStatus();
  const { themeOverride, setTheme, language, setLanguage } = useLocalSettingsContext();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [notifySessionStart, setNotifySessionStart] = useState(true);
  const [notifySessionEnd, setNotifySessionEnd] = useState(true);
  const [notifyMembershipExpiry, setNotifyMembershipExpiry] = useState(true);

  const uid = user?.user_id;

  const loadPreferences = useCallback(async () => {
    if (!uid) return;
    const cached = await loadCachedUserProfile(uid);
    if (cached?.data?.preferences) {
      const prefs = cached.data.preferences;
      setNotifySessionStart(prefs.notify_session_start ?? true);
      setNotifySessionEnd(prefs.notify_session_end ?? true);
      setNotifyMembershipExpiry(prefs.notify_membership_expiry ?? true);
    }
    setLoading(true);
    try {
      const profile = await getUserProfile(uid);
      const prefs = profile.preferences;
      if (prefs) {
        setNotifySessionStart(prefs.notify_session_start ?? true);
        setNotifySessionEnd(prefs.notify_session_end ?? true);
        setNotifyMembershipExpiry(prefs.notify_membership_expiry ?? true);
      }
      void persistUserProfileCache(uid, profile);
    } catch {
      // Keep cached or defaults on error
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  const updatePreference = useCallback(
    async (key: keyof UserPreferences, value: boolean) => {
      if (!uid) return;
      if (!isOnline) {
        Alert.alert('Offline', 'Notification preferences sync when you\'re back online.');
        return;
      }
      setSaving(key);
      try {
        const payload: UserPreferences = {
          notify_session_start: key === 'notify_session_start' ? value : notifySessionStart,
          notify_session_end: key === 'notify_session_end' ? value : notifySessionEnd,
          notify_membership_expiry:
            key === 'notify_membership_expiry' ? value : notifyMembershipExpiry,
        };
        await updateUserProfile(uid, { preferences: payload });
        await refreshUser();
        if (key === 'notify_session_start') setNotifySessionStart(value);
        if (key === 'notify_session_end') setNotifySessionEnd(value);
        if (key === 'notify_membership_expiry') setNotifyMembershipExpiry(value);
      } finally {
        setSaving(null);
      }
    },
    [
      uid,
      isOnline,
      notifySessionStart,
      notifySessionEnd,
      notifyMembershipExpiry,
      refreshUser,
    ],
  );

  if (!user) return null;
  if (loading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator size="large" />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Notifications (server)
        </ThemedText>
        <ThemedText style={styles.hint}>
          These preferences are saved to your account and apply across devices.
        </ThemedText>
        <View style={styles.row}>
          <ThemedText style={styles.rowLabel}>Session start</ThemedText>
          <Switch
            value={notifySessionStart}
            onValueChange={(v) => updatePreference('notify_session_start', v)}
            disabled={saving !== null || !isOnline}
          />
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.rowLabel}>Session end</ThemedText>
          <Switch
            value={notifySessionEnd}
            onValueChange={(v) => updatePreference('notify_session_end', v)}
            disabled={saving !== null || !isOnline}
          />
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.rowLabel}>Membership expiry</ThemedText>
          <Switch
            value={notifyMembershipExpiry}
            onValueChange={(v) => updatePreference('notify_membership_expiry', v)}
            disabled={saving !== null || !isOnline}
          />
        </View>

        <ThemedText type="subtitle" style={[styles.sectionTitle, styles.sectionTop]}>
          Theme (this device)
        </ThemedText>
        <ThemedText style={styles.hint}>
          Stored on this device only. Theme applies immediately.
        </ThemedText>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((opt) => (
            <Pressable
              key={opt.value}
              style={[
                styles.themeOption,
                themeOverride === opt.value && styles.themeOptionActive,
              ]}
              onPress={() => setTheme(opt.value)}
            >
              <ThemedText
                style={themeOverride === opt.value ? styles.themeOptionTextActive : undefined}
              >
                {opt.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <ThemedText type="subtitle" style={[styles.sectionTitle, styles.sectionTop]}>
          Language (this device)
        </ThemedText>
        <ThemedText style={styles.hint}>
          Stored on this device. Full i18n support coming in a future update.
        </ThemedText>
        <View style={styles.row}>
          <ThemedText style={styles.rowLabel}>
            Current: {language || 'Device default'}
          </ThemedText>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 24, paddingBottom: 48 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { marginBottom: 4 },
  sectionTop: { marginTop: 24 },
  hint: { fontSize: 14, opacity: 0.8, marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowLabel: { flex: 1 },
  themeRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  themeOption: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  themeOptionActive: {
    borderColor: '#0a7ea4',
    backgroundColor: 'rgba(10, 126, 164, 0.15)',
  },
  themeOptionTextActive: { color: '#0a7ea4', fontWeight: '600' },
});
