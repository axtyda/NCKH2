/**
 * Unit tests for user profile/preferences API (mobile settings).
 * Covers: getUserProfile, updateUserProfile, loadCachedUserProfile, persistUserProfileCache.
 * See docs/ai/testing/feature-mobile-settings.md.
 */

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      setItem: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      removeItem: jest.fn((key: string) => {
        store.delete(key);
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('./auth', () => ({
  authorizedFetch: jest.fn(),
}));

const { authorizedFetch } = require('./auth') as { authorizedFetch: jest.Mock };
const {
  getUserProfile,
  updateUserProfile,
  loadCachedUserProfile,
  persistUserProfileCache,
  clearUserProfileCache,
} = require('./user');

describe('user api (profile & preferences)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getUserProfile', () => {
    it('calls GET /users/:uid and returns profile without password', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        user_id: 'UID1',
        user_name: 'alice',
        profile: { full_name: 'Alice', email: 'alice@example.com', phone: 111 },
        preferences: { notify_session_start: true, notify_session_end: false },
      });

      const profile = await getUserProfile('UID1');

      expect(authorizedFetch).toHaveBeenCalledWith('/users/UID1', { method: 'GET' });
      expect(profile.user_id).toBe('UID1');
      expect(profile.user_name).toBe('alice');
      expect(profile.profile?.full_name).toBe('Alice');
      expect(profile.preferences?.notify_session_start).toBe(true);
    });

    it('encodes uid for safe URL', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({ user_id: 'UID/x', user_name: 'u' });

      await getUserProfile('UID/x');

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/users/UID%2Fx',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('throws when request fails', async () => {
      (authorizedFetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      await expect(getUserProfile('UID1')).rejects.toThrow('Network error');
    });
  });

  describe('updateUserProfile', () => {
    it('calls PUT /users/:uid with profile and returns updated user', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        user_id: 'UID1',
        user_name: 'existing',
        profile: { full_name: 'New Name', email: 'new@example.com' },
      });

      const result = await updateUserProfile('UID1', {
        profile: { full_name: 'New Name', email: 'new@example.com' },
      });

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/users/UID1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            profile: { full_name: 'New Name', email: 'new@example.com' },
          }),
        })
      );
      expect(result.profile?.full_name).toBe('New Name');
    });

    it('sends preferences only when updating preferences', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({
        user_id: 'UID1',
        preferences: { notify_session_start: false, notify_session_end: true },
      });

      await updateUserProfile('UID1', {
        preferences: {
          notify_session_start: false,
          notify_session_end: true,
          notify_membership_expiry: true,
        },
      });

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/users/UID1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            preferences: {
              notify_session_start: false,
              notify_session_end: true,
              notify_membership_expiry: true,
            },
          }),
        })
      );
    });

    it('sends current_password and password when changing password', async () => {
      (authorizedFetch as jest.Mock).mockResolvedValue({ user_id: 'UID1' });

      await updateUserProfile('UID1', {
        password: 'newpass',
        current_password: 'oldpass',
      });

      expect(authorizedFetch).toHaveBeenCalledWith(
        '/users/UID1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            password: 'newpass',
            current_password: 'oldpass',
          }),
        })
      );
    });
  });

  describe('user profile cache (offline)', () => {
    it('persists and loads user profile cache', async () => {
      const profile = {
        user_id: 'UID1',
        user_name: 'alice',
        profile: { full_name: 'Alice', email: 'alice@example.com' },
        preferences: { notify_session_start: true },
      };
      await persistUserProfileCache('UID1', profile);
      const cached = await loadCachedUserProfile('UID1');
      expect(cached).not.toBeNull();
      expect(cached?.data).toEqual(profile);
      expect(typeof cached?.updatedAt).toBe('string');
    });

    it('returns null when profile cache is missing or invalid', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      const missing = await loadCachedUserProfile('UID2');
      expect(missing).toBeNull();

      AsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify({ data: null }));
      const invalid = await loadCachedUserProfile('UID2');
      expect(invalid).toBeNull();
    });

    it('clearUserProfileCache removes profile cache for uid', async () => {
      const profile = { user_id: 'UID1', user_name: 'alice' };
      await persistUserProfileCache('UID1', profile);
      await clearUserProfileCache('UID1');
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('user_profile_cache_v1_UID1');
    });
  });
});
