/**
 * Local-only app settings (theme, language). Persisted with AsyncStorage.
 * Logout clears auth/sensitive data; theme/language are not sensitive and persist across logout.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'app_settings_theme';
const LANGUAGE_KEY = 'app_settings_language';

export type ThemeSetting = 'light' | 'dark' | 'system';
export type LanguageSetting = string; // e.g. 'en', 'vi', or '' for device default

export async function getStoredTheme(): Promise<ThemeSetting> {
  try {
    const v = await AsyncStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {}
  return 'system';
}

/** Best-effort: when AsyncStorage native module is unavailable (e.g. some Expo/web envs), no-op instead of throwing. */
export async function setStoredTheme(value: ThemeSetting): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, value);
  } catch {
    // Native module null or storage unavailable; theme still applies in memory for this session
  }
}

export async function getStoredLanguage(): Promise<LanguageSetting> {
  try {
    const v = await AsyncStorage.getItem(LANGUAGE_KEY);
    return v ?? '';
  } catch {}
  return '';
}

/** Best-effort: when AsyncStorage native module is unavailable, no-op instead of throwing. */
export async function setStoredLanguage(value: string): Promise<void> {
  try {
    if (value) {
      await AsyncStorage.setItem(LANGUAGE_KEY, value);
    } else {
      await AsyncStorage.removeItem(LANGUAGE_KEY);
    }
  } catch {
    // Storage unavailable; language still applies in memory for this session
  }
}
