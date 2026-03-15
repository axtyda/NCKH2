/**
 * Unit tests for local settings (theme, language) persistence.
 * See docs/ai/testing/feature-mobile-settings.md.
 */

jest.mock('@react-native-async-storage/async-storage', () => {
  const getItem = jest.fn();
  const setItem = jest.fn();
  const removeItem = jest.fn();
  return {
    __esModule: true,
    default: { getItem, setItem, removeItem },
  };
});

const AsyncStorage = require('@react-native-async-storage/async-storage').default;
const {
  getStoredTheme,
  setStoredTheme,
  getStoredLanguage,
  setStoredLanguage,
} = require('./localSettings');

describe('localSettings', () => {
  beforeEach(() => {
    AsyncStorage.getItem.mockReset();
    AsyncStorage.setItem.mockReset();
    AsyncStorage.removeItem.mockReset();
  });

  describe('getStoredTheme', () => {
    it('returns stored theme when valid (light, dark, system)', async () => {
      AsyncStorage.getItem.mockResolvedValue('dark');
      expect(await getStoredTheme()).toBe('dark');

      AsyncStorage.getItem.mockResolvedValue('light');
      expect(await getStoredTheme()).toBe('light');

      AsyncStorage.getItem.mockResolvedValue('system');
      expect(await getStoredTheme()).toBe('system');
    });

    it('returns system when key is missing or invalid', async () => {
      AsyncStorage.getItem.mockResolvedValue(null);
      expect(await getStoredTheme()).toBe('system');

      AsyncStorage.getItem.mockResolvedValue('invalid');
      expect(await getStoredTheme()).toBe('system');
    });

    it('returns system when getItem throws', async () => {
      AsyncStorage.getItem.mockRejectedValue(new Error('storage error'));
      expect(await getStoredTheme()).toBe('system');
    });
  });

  describe('setStoredTheme', () => {
    it('calls setItem with theme value', async () => {
      AsyncStorage.setItem.mockResolvedValue(undefined);
      await setStoredTheme('light');
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('app_settings_theme', 'light');
    });
  });

  describe('getStoredLanguage', () => {
    it('returns stored language when present', async () => {
      AsyncStorage.getItem.mockResolvedValue('vi');
      expect(await getStoredLanguage()).toBe('vi');
    });

    it('returns empty string when key is missing', async () => {
      AsyncStorage.getItem.mockResolvedValue(null);
      expect(await getStoredLanguage()).toBe('');
    });

    it('returns empty string when getItem throws', async () => {
      AsyncStorage.getItem.mockRejectedValue(new Error('storage error'));
      expect(await getStoredLanguage()).toBe('');
    });
  });

  describe('setStoredLanguage', () => {
    it('calls setItem when value is non-empty', async () => {
      AsyncStorage.setItem.mockResolvedValue(undefined);
      await setStoredLanguage('en');
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('app_settings_language', 'en');
    });

    it('calls removeItem when value is empty', async () => {
      AsyncStorage.removeItem.mockResolvedValue(undefined);
      await setStoredLanguage('');
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('app_settings_language');
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });
  });
});
