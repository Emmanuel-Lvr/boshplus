import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** The Study Tools: one stack inside the app's own, so Back from any tool returns to the toolbox and then to Profile. */
export default function StudyToolsLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.surface } }} />;
}
