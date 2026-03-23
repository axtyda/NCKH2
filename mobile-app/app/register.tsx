import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { useAuth } from '@/hooks/useAuth';

// Color Palette from DESIGN_GUIDELINE.md
const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  inputBg: '#F8F9FA',
  inputBorder: '#E5E7EB',
};

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();

  const [email, setEmail] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async () => {
    if (!email || !userName || !password || !confirmPassword) {
      Alert.alert('Missing fields', 'Please fill in all fields.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password mismatch', 'Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        user_name: userName,
        password,
        profile: {
          email
        }
      });
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Registration failed', err?.message || 'Unable to register. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}>
          <View style={styles.backgroundContainer}>
            <ThemedView style={styles.card}>
              <ThemedText type="title" style={styles.title}>
                Create Account
              </ThemedText>
              <ThemedText style={styles.subtitle}>
                Join CarPark App today
              </ThemedText>

              <View style={styles.form}>
                <View style={styles.field}>
                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Email
                  </ThemedText>
                  <TextInput
                    style={styles.input}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={COLORS.textBody}
                  />
                </View>

                <View style={styles.field}>
                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Username
                  </ThemedText>
                  <TextInput
                    style={styles.input}
                    autoCapitalize="none"
                    value={userName}
                    onChangeText={setUserName}
                    placeholder="yourusername"
                    placeholderTextColor={COLORS.textBody}
                  />
                </View>

                <View style={styles.field}>
                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Password
                  </ThemedText>
                  <TextInput
                    style={styles.input}
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.textBody}
                  />
                </View>

                <View style={styles.field}>
                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Confirm Password
                  </ThemedText>
                  <TextInput
                    style={styles.input}
                    secureTextEntry
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.textBody}
                  />
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.button,
                    pressed && styles.buttonPressed,
                    submitting && styles.buttonDisabled,
                  ]}
                  onPress={handleSubmit}
                  disabled={submitting}>
                  <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                    {submitting ? 'Creating account...' : 'Create Account'}
                  </ThemedText>
                </Pressable>
              </View>

              <View style={styles.footer}>
                <ThemedText style={styles.footerText}>
                  Already have an account?
                </ThemedText>
                <Link href="/login" asChild>
                  <Pressable hitSlop={10}>
                    <ThemedText type="defaultSemiBold" style={styles.link}>
                      Sign in
                    </ThemedText>
                  </Pressable>
                </Link>
              </View>
            </ThemedView>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboardAvoid: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContainer: {
    flexGrow: 1,
  },
  backgroundContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: 24,
    paddingVertical: 48,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 32,
    padding: 32,
    // Soft Drop-shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.05,
    shadowRadius: 24,
    elevation: 8,
  },
  title: {
    textAlign: 'center',
    color: COLORS.textTitle,
    fontSize: 26,
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    color: COLORS.textBody,
    fontSize: 15,
    marginBottom: 32,
  },
  form: {
    gap: 16,
  },
  field: {
    gap: 8,
  },
  label: {
    color: COLORS.textTitle,
    fontSize: 14,
    marginLeft: 4,
  },
  input: {
    backgroundColor: COLORS.inputBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 15,
    color: COLORS.textTitle,
  },
  button: {
    backgroundColor: COLORS.primary,
    borderRadius: 99,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 4,
  },
  buttonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
  },
  footerText: {
    color: COLORS.textBody,
    fontSize: 14,
  },
  link: {
    color: COLORS.primary,
    fontSize: 14,
  },
});
