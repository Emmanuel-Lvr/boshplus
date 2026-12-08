import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** The Explore area: eight learning sections fed by free, open sources, in one stack so Back always returns to its hub. */
export default function ExploreLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.surface } }} />;
}
