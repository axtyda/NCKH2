import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/hooks/useAuth';

export default function LoginScreen() {
  const router = useRouter();
  const { login, initializing, user } = useAuth();

  const [emailOrUserName, setEmailOrUserName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!initializing && user) {
      // Already logged in; send to main app
      router.replace('/(tabs)');
    }
  }, [initializing, user, router]);

  const handleSubmit = async () => {
    if (!emailOrUserName || !password) {
      Alert.alert('Missing fields', 'Please enter your email/username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        emailOrUserName.includes('@')
          ? { email: emailOrUserName.trim(), password }
          : { user_name: emailOrUserName.trim(), password };

      await login(payload);
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Login failed', err?.message ?? 'Unable to login. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ThemedView style={styles.container}>
        <ThemedText type="title" style={styles.title}>
          Sign in
        </ThemedText>

        <View style={styles.field}>
          <ThemedText type="defaultSemiBold">Email or username</ThemedText>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            value={emailOrUserName}
            onChangeText={setEmailOrUserName}
            placeholder="you@example.com"
          />
        </View>

        <View style={styles.field}>
          <ThemedText type="defaultSemiBold">Password</ThemedText>
          <TextInput
            style={styles.input}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
          />
        </View>

        <Pressable style={styles.button} onPress={handleSubmit} disabled={submitting}>
          <ThemedText type="defaultSemiBold" style={styles.buttonText}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </ThemedText>
        </Pressable>

        <View style={styles.footer}>
          <ThemedText>New here?</ThemedText>
          <Link href="/register">
            <ThemedText type="link">Create an account</ThemedText>
          </Link>
        </View>
      </ThemedView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  field: {
    gap: 4,
  },
  input: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'white',
  },
  button: {
    marginTop: 16,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#0a7ea4',
  },
  buttonText: {
    color: 'white',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
  },
});

