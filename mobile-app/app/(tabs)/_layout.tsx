import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/ui/HapticTab';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/hooks/useAuth';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const { user, initializing } = useAuth();

  /**
   * History (session receipts): for users who have bought membership at least once.
   * Active members match via membership_plan.status === 'yes'. After expiry, status may
   * no longer be "yes" but the user keeps their RFID (RFID is only issued with membership).
   * Non-empty rfid_cards then still means "was a member" so History stays available.
   */
  const hasActiveMembership =
    !!user &&
    !!user.membership_plan &&
    (user.membership_plan as any).status === 'yes';
  const hasRfidCard =
    !!user && Array.isArray(user.rfid_cards) && user.rfid_cards.length > 0;
  const showHistoryTab = hasActiveMembership || hasRfidCard;

  // if (initializing) {
  //   return null;
  // }

  // if (!user) {
  //   return <Redirect href="/login" />;
  // }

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
            />
          ),
          href: showHistoryTab ? undefined : null,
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
