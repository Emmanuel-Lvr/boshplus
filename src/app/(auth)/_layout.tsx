import { Stack } from 'expo-router';

import { colors } from '@/theme';

/**
 * Onboarding always starts at the Welcome screen (four short intro screens, then "Hi, I'm Ollie"): the root layout sends a
 * student who is not ready there (`redirectTo` in src/app/_layout.tsx), and a link straight into a later step keeps Welcome
 * below it (`anchor`). A student part-way through the setup is sent on from there to "Hi, I'm Ollie".
 */
export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'slide_from_right' }} />;
}
