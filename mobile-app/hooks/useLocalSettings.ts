/**
 * Local settings (theme, language) with persistence.
 * Theme is applied at root via this hook; language is stored for future i18n.
 */
import { useCallback, useEffect, useState } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import {
  type ThemeSetting,
  type LanguageSetting,
  getStoredTheme,
  setStoredTheme,
  getStoredLanguage,
  setStoredLanguage,
} from '@/lib/localSettings';

export function useLocalSettings() {
  const systemScheme = useSystemColorScheme();
  const [themeOverride, setThemeOverride] = useState<ThemeSetting | null>(null);
  const [language, setLanguageState] = useState<LanguageSetting>('');
  const [ready, setReady] = useState(false);

  // Load stored theme and language at mount
  useEffect(() => {
    let isMounted = true;
    Promise.all([getStoredTheme(), getStoredLanguage()])
      .then(([t, l]) => {
        if (isMounted) {
          setThemeOverride(t);
          setLanguageState(l);
          setReady(true);
        }
      })
      .catch(() => {
        if (isMounted) {
          setThemeOverride('system');
          setReady(true);
        }
      });
  }, []);

  const setTheme = useCallback(async (value: ThemeSetting) => {
    setThemeOverride(value);
    try {
      await setStoredTheme(value);
    } catch {
      // Persistence failed (e.g. AsyncStorage native module null); theme still applied in memory
    }
  }, []);

  const setLanguage = useCallback(async (value: LanguageSetting) => {
    setLanguageState(value);
    try {
      await setStoredLanguage(value);
    } catch {
      // Persistence failed; language still applied in memory
    }
  }, []);

  const effectiveTheme: 'light' | 'dark' =
    themeOverride === 'dark' || themeOverride === 'light'
      ? themeOverride
      : (systemScheme === 'dark' ? 'dark' : 'light');

  return {
    theme: effectiveTheme,
    themeOverride: themeOverride ?? 'system',
    setTheme,
    language,
    setLanguage,
    ready,
  };
}
