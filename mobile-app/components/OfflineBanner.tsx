import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { ThemedText } from './ui/ThemedText';

/**
 * Global banner shown when the app is offline. Renders nothing when online.
 */
export function OfflineBanner() {
  const { isOnline } = useNetworkStatus();
  if (isOnline) return null;
  return (
    <View style={styles.banner}>
      <ThemedText style={styles.text}>You're offline – showing cached data.</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#B45309',
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
});
