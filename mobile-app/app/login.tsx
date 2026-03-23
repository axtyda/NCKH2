import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  const [emailOrUserName, setEmailOrUserName] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async () => {
    if (!emailOrUserName || !password) {
      Alert.alert('Missing fields', 'Please enter your email/username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const isEmail = emailOrUserName.includes('@');
      const payload = isEmail ? { email: emailOrUserName, password } : { user_name: emailOrUserName, password };
      await login(payload);
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Login failed', err?.message || 'Unable to login. Please try again.');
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
        <View style={styles.backgroundContainer}>
          <ThemedView style={styles.card}>
            <ThemedText type="title" style={styles.title}>
              Welcome Back
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              Sign in to continue to CarPark App
            </ThemedText>

            <View style={styles.form}>
              <View style={styles.field}>
                <ThemedText type="defaultSemiBold" style={styles.label}>
                  Email or username
                </ThemedText>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={emailOrUserName}
                  onChangeText={setEmailOrUserName}
                  placeholder="you@example.com"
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
                <Link href={"/forgot-password" as any} asChild>
                  <Pressable style={styles.forgotPasswordBtn}>
                    <ThemedText style={styles.forgotPasswordText}>Forgot Password?</ThemedText>
                  </Pressable>
                </Link>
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
                  {submitting ? 'Signing in...' : 'Sign In'}
                </ThemedText>
              </Pressable>
            </View>

            <View style={styles.footer}>
              <ThemedText style={styles.footerText}>New here?</ThemedText>
              <Link href="/register" asChild>
                <Pressable hitSlop={10}>
                  <ThemedText type="defaultSemiBold" style={styles.link}>
                    Create an account
                  </ThemedText>
                </Pressable>
              </Link>
            </View>
          </ThemedView>
        </View>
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
  },
  backgroundContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: 24,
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
    gap: 20,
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
    marginTop: 12,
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
  forgotPasswordBtn: {
    alignSelf: 'flex-end',
    marginTop: 4,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  forgotPasswordText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '600',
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
