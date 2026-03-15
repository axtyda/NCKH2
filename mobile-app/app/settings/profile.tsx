import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  getUserProfile,
  loadCachedUserProfile,
  persistUserProfileCache,
  updateUserProfile,
  type UserProfilePayload,
} from '@/api/user';

export default function ProfileEditScreen() {
  const { user, refreshUser } = useAuth();
  const { isOnline } = useNetworkStatus();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  const uid = user?.user_id;
  const loadProfile = useCallback(async () => {
    if (!uid) return;
    setError(null);
    const cached = await loadCachedUserProfile(uid);
    if (cached?.data) {
      setFullName(cached.data.profile?.full_name ?? '');
      setEmail(cached.data.profile?.email ?? '');
      setPhone(cached.data.profile?.phone != null ? String(cached.data.profile.phone) : '');
    }
    setLoading(true);
    try {
      const profile = await getUserProfile(uid);
      setFullName(profile.profile?.full_name ?? '');
      setEmail(profile.profile?.email ?? '');
      setPhone(profile.profile?.phone != null ? String(profile.profile.phone) : '');
      void persistUserProfileCache(uid, profile);
    } catch (e: any) {
      if (!cached?.data) setError(e?.message ?? 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async () => {
    if (!uid) return;
    if (!isOnline) {
      Alert.alert('Offline', 'Save when you\'re back online to update your profile.');
      return;
    }
    setSaving(true);
    setError(null);
    const payload: UserProfilePayload = {
      profile: {
        full_name: fullName || undefined,
        email: email || undefined,
        phone: phone ? Number(phone) || undefined : undefined,
      },
    };
    if (password.trim()) {
      if (!currentPassword.trim()) {
        setError('Current password is required to set a new password');
        setSaving(false);
        return;
      }
      payload.current_password = currentPassword;
      payload.password = password;
    }
    try {
      await updateUserProfile(uid, payload);
      await refreshUser();
      Alert.alert('Saved', 'Your profile has been updated.');
      setPassword('');
      setCurrentPassword('');
    } catch (e: any) {
      setError(e?.message ?? e?.body?.error ?? 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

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
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboard}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {error ? (
            <ThemedText style={styles.error}>{error}</ThemedText>
          ) : null}
          <View style={styles.field}>
            <ThemedText style={styles.label}>Full name</ThemedText>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your name"
              placeholderTextColor="#687076"
              autoCapitalize="words"
            />
          </View>
          <View style={styles.field}>
            <ThemedText style={styles.label}>Email</ThemedText>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="email@example.com"
              placeholderTextColor="#687076"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          <View style={styles.field}>
            <ThemedText style={styles.label}>Phone</ThemedText>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="Phone number"
              placeholderTextColor="#687076"
              keyboardType="phone-pad"
            />
          </View>
          <View style={styles.section}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Change password
            </ThemedText>
            <View style={styles.field}>
              <ThemedText style={styles.label}>Current password</ThemedText>
              <TextInput
                style={styles.input}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Required to set new password"
                placeholderTextColor="#687076"
                secureTextEntry
              />
            </View>
            <View style={styles.field}>
              <ThemedText style={styles.label}>New password</ThemedText>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Leave blank to keep current"
                placeholderTextColor="#687076"
                secureTextEntry
              />
            </View>
          </View>
          <Pressable
            style={({ pressed }) => [styles.saveButton, pressed && styles.saveButtonPressed]}
            onPress={handleSave}
            disabled={saving}
          >
            <ThemedText type="link">
              {saving ? 'Saving…' : 'Save changes'}
            </ThemedText>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  keyboard: { flex: 1 },
  scroll: { padding: 24, paddingBottom: 48 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  error: { color: '#c0392b', marginBottom: 12 },
  section: { marginTop: 24 },
  sectionTitle: { marginBottom: 8 },
  field: { marginBottom: 16 },
  label: { marginBottom: 4, fontSize: 14 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    minHeight: 44,
  },
  saveButton: { marginTop: 24, alignSelf: 'flex-start', paddingVertical: 8 },
  saveButtonPressed: { opacity: 0.7 },
});
