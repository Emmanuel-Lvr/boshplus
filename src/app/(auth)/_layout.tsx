import { Stack } from 'expo-router';

import { colors } from '@/theme';

/**
 * Onboarding always starts at the Welcome screen (six short intro slides, then "Hi, I’m Ollie"): the root layout sends a
 * student who is not ready there (`redirectTo` in src/app/_layout.tsx), and a link straight into a later step keeps Welcome
 * below it (`anchor`). A student part-way through the setup is sent on from there to "Hi, I’m Ollie".
 */
export const unstable_settings = { anchor: 'welcome' };

const INTRO_SCREENS = ['welcome', 'intro-path', 'intro-tutor', 'intro-practise', 'intro-lab', 'intro-streak'];

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'slide_from_right' }}>
      {/* Each intro slide pours its colour over the screen before moving on, so the next one just fades in under it. */}
      {INTRO_SCREENS.map((name) => (
        <Stack.Screen key={name} name={name} options={{ animation: 'fade', animationDuration: 220 }} />
      ))}
    </Stack>
  );
}
