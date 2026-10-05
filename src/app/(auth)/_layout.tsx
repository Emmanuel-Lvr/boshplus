import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Onboarding always starts at the Ollie intro, whichever auth route the app first resolves to. */
export const unstable_settings = { initialRouteName: 'journey' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'slide_from_right' }} />;
}
