import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { OfflineBanner } from '@/components/OfflineBanner';
import { SyncTrigger } from '@/components/SyncTrigger';
import { LocalSettingsProvider, useLocalSettingsContext } from '@/contexts/LocalSettingsContext';
import { AuthProvider } from '@/hooks/useAuth';

export const unstable_settings = {
  anchor: '(tabs)',
};

function ThemedStack() {
  const { theme: colorScheme } = useLocalSettingsContext();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <LocalSettingsProvider>
      <AuthProvider>
        <OfflineBanner />
        <SyncTrigger />
        <ThemedStack />
      </AuthProvider>
    </LocalSettingsProvider>
  );
}
