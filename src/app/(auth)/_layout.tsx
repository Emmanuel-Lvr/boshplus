import { Stack } from 'expo-router';

import { colors } from '@/theme';

/**
 * Onboarding always starts at the Welcome screen (four short intro screens, then "Hi, I'm Ollie"), whichever auth route
 * the app first resolves to. A student part-way through the setup is sent on from there to "Hi, I'm Ollie".
 */
export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'slide_from_right' }} />;
}
