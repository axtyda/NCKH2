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
import { useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ui/ThemedText';
import { ThemedView } from '@/components/ui/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { forgotPassword } from '@/api/auth';

const COLORS = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  primary: '#3B82F6',
  textTitle: '#1C1E21',
  textBody: '#9BA1A6',
  inputBg: '#F8F9FA',
  inputBorder: '#E5E7EB',
};

export default function ForgotPasswordScreen() {
  const router = useRouter();

  const [email, setEmail] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const handleSubmit = async () => {
    if (!email) {
      Alert.alert('Missing field', 'Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      await forgotPassword(email);
      setIsSuccess(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Unable to send reset link. Please try again.');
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
          
          <Pressable onPress={() => router.back()} style={styles.backButton}>
             <IconSymbol name="chevron.left" size={28} color={COLORS.textTitle} />
          </Pressable>

          <ThemedView style={styles.card}>
            <ThemedText type="title" style={styles.title}>
              Reset Password
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              {isSuccess 
                ? "We've sent a password reset link to your email." 
                : "Enter your email address to receive a password reset link."}
            </ThemedText>

            {!isSuccess ? (
              <View style={styles.form}>
                <View style={styles.field}>
                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Email Address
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

                <Pressable
                  style={({ pressed }) => [
                    styles.button,
                    pressed && styles.buttonPressed,
                    submitting && styles.buttonDisabled,
                  ]}
                  onPress={handleSubmit}
                  disabled={submitting}>
                  <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                    {submitting ? 'Sending...' : 'Send Reset Link'}
                  </ThemedText>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={styles.button}
                onPress={() => router.replace('/login')}>
                <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                  Back to Login
                </ThemedText>
              </Pressable>
            )}
          </ThemedView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  keyboardAvoid: { flex: 1 },
  backgroundContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: 24,
  },
  backButton: {
    position: 'absolute',
    top: 24,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
    zIndex: 10,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 32,
    padding: 32,
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.05, shadowRadius: 24, elevation: 8,
  },
  title: { textAlign: 'center', color: COLORS.textTitle, fontSize: 26, marginBottom: 8 },
  subtitle: { textAlign: 'center', color: COLORS.textBody, fontSize: 15, marginBottom: 32, lineHeight: 22 },
  form: { gap: 20 },
  field: { gap: 8 },
  label: { color: COLORS.textTitle, fontSize: 14, marginLeft: 4 },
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
    shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 4,
  },
  buttonPressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
