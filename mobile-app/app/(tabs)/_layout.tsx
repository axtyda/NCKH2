/**
 * Tab layout: Home, Explore, History, Account.
 *
 * History tab visibility (hasMembership):
 * - Enabled for users who have bought membership once (membership_plan.status === 'yes'),
 *   or who have at least one rfid_card (fallback when membership is expired). So we do not
 *   require rfid_cards for users with active membership.
 */
import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { useLocalSettingsContext } from '@/contexts/LocalSettingsContext';
import { useAuth } from '@/hooks/useAuth';

export default function TabLayout() {
  const { theme: colorScheme } = useLocalSettingsContext();
  const { user, initializing } = useAuth();

  // History tab: available for users who have bought membership once (status === 'yes').
  // rfid_cards is a fallback so History stays available when membership is expired.
  const hasActiveMembership =
    !!user?.membership_plan && (user.membership_plan as any).status === 'yes';
  const hasRfidCards = Array.isArray(user?.rfid_cards) && user.rfid_cards.length > 0;
  const hasMembership = hasActiveMembership || hasRfidCards;

  if (initializing) {
    return null;
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        headerShown: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="paperplane.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color }) => (
            <IconSymbol
              size={28}
              name="clock.fill"
              color={color}
              style={!hasMembership ? { opacity: 0.4 } : undefined}
            />
          ),
          tabBarButton: (props) => (
            <HapticTab
              {...props}
              disabled={!hasMembership}
              style={[props.style, !hasMembership && { opacity: 0.4 }]}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Account',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="person.crop.circle" color={color} />,
        }}
      />
    </Tabs>
  );
}
