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
  Image,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useAuth } from '@/hooks/useAuth';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  getUserProfile,
  loadCachedUserProfile,
  persistUserProfileCache,
  updateUserProfile,
  type UserProfilePayload,
} from '@/api/user';

const COLORS = {
  headerBg: '#FF7461', // Coral/Orange from image
  background: '#FFFFFF',
  textTitle: '#000000',
  textLabel: '#111827',
  textSecondary: '#6B7280',
  inputBorder: '#D1D5DB',
  buttonBg: '#1A202C', // Very dark color from image
};

export default function ProfileEditScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  const { isOnline } = useNetworkStatus();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const uid = user?.user_id;

  const loadProfile = useCallback(async () => {
    if (!uid) return;
    setError(null);
    const cached = await loadCachedUserProfile(uid);
    if (cached?.data) {
      setFullName(cached.data.profile?.full_name ?? user?.user_name ?? '');
      setEmail(cached.data.profile?.email ?? '');
      setPhone(cached.data.profile?.phone != null ? String(cached.data.profile.phone) : '');
    }
    setLoading(true);
    try {
      const profile = await getUserProfile(uid);
      setFullName(profile.profile?.full_name ?? user?.user_name ?? '');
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
      payload.password = password; // In reality, many APIs need current password, but the mock UI doesn't have it
    }
    
    try {
      await updateUserProfile(uid, payload);
      await refreshUser();
      Alert.alert('Saved', 'Your profile has been updated.');
      setPassword('');
    } catch (e: any) {
      setError(e?.message ?? e?.body?.error ?? 'Failed to update profile');
      Alert.alert('Update Failed', e?.message ?? 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
          
          {/* Header Rectangle */}
          <View style={[styles.headerRect, { paddingTop: insets.top }]}>
            <View style={styles.headerToolbar}>
              <Pressable onPress={() => router.back()} style={styles.iconBtn}>
                <IconSymbol name="arrow.left" size={24} color="#FFF" />
              </Pressable>
              <ThemedText style={styles.headerTitle}>Edit Profile</ThemedText>
              <Pressable style={styles.iconBtn}>
                <IconSymbol name="square.and.arrow.up" size={24} color="#FFF" />
              </Pressable>
            </View>
          </View>

          {/* Content Overlapping Header */}
          <View style={styles.contentBody}>
            
            <View style={styles.avatarSection}>
              {/* Avatar Circle */}
              <View style={styles.avatarContainer}>
                {loading ? (
                  <ActivityIndicator color={COLORS.headerBg} />
                ) : (
                  <Image 
                    source={{ uri: `https://robohash.org/${uid}?set=set4&size=300x300` }} 
                    style={styles.avatarImage} 
                  />
                )}
              </View>
              <ThemedText style={styles.changePictureText}>Change Picture</ThemedText>
            </View>

            <View style={styles.formContainer}>
               
              <View style={styles.fieldRow}>
                <ThemedText style={styles.label}>Username</ThemedText>
                <TextInput
                  style={styles.input}
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Your Name"
                  placeholderTextColor={COLORS.textSecondary}
                />
              </View>

              <View style={styles.fieldRow}>
                <ThemedText style={styles.label}>Email I'd</ThemedText>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@email.com"
                  placeholderTextColor={COLORS.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.fieldRow}>
                <ThemedText style={styles.label}>Phone Number</ThemedText>
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+1..."
                  placeholderTextColor={COLORS.textSecondary}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.fieldRow}>
                <ThemedText style={styles.label}>Password</ThemedText>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Leave blank to keep same"
                  placeholderTextColor={COLORS.textSecondary}
                  secureTextEntry
                />
              </View>

            </View>

            <Pressable
              style={({ pressed }) => [styles.updateButton, pressed && styles.updateButtonPressed]}
              onPress={handleSave}
              disabled={saving || loading}
            >
              <ThemedText style={styles.updateButtonText}>
                {saving ? 'Updating...' : 'Update'}
              </ThemedText>
            </Pressable>
            
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboard: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  headerRect: {
    backgroundColor: COLORS.headerBg,
    height: 180,
    width: '100%',
  },
  headerToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 10,
  },
  iconBtn: {
    padding: 4,
  },
  headerTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  contentBody: {
    flex: 1,
    paddingHorizontal: 24,
  },
  avatarSection: {
    alignItems: 'center',
    marginTop: -60, // Overlap the header
    marginBottom: 32,
  },
  avatarContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  changePictureText: {
    color: COLORS.textTitle,
    marginTop: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  formContainer: {
    gap: 20,
    marginBottom: 40,
  },
  fieldRow: {
    gap: 8,
  },
  label: {
    color: COLORS.textLabel,
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.textTitle,
  },
  updateButton: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateButtonPressed: {
    opacity: 0.8,
  },
  updateButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
