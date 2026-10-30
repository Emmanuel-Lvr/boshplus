import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Settings is a small stack: the hub, and one screen for each kind of choice. */
export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'slide_from_right' }} />;
}
