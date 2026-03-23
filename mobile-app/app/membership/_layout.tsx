import { Stack } from 'expo-router';

export default function MembershipLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="overview" />
      <Stack.Screen name="wallet" />
      <Stack.Screen name="plans" />
      <Stack.Screen name="purchase" />
    </Stack>
  );
}
