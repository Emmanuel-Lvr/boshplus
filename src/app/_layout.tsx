import '../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { warmSounds } from '@/lib/sounds';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { colors, FONT_ASSETS } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const scheme = useColorScheme();
  const sessionHydrated = useSessionStore((s) => s.hydrated);
  const academicHydrated = useAcademicStore((s) => s.hydrated);
  const signedIn = useSessionStore((s) => s.signedIn);
  const hasProfile = useAcademicStore((s) => s.profile !== null);
  const hydrated = sessionHydrated && academicHydrated;
  // The app proper needs a signed-in student AND an academic profile: without one there is no path to show.
  const ready = signedIn && hasProfile;

  useEffect(() => {
    if ((fontsLoaded || fontError) && hydrated) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError, hydrated]);

  useEffect(() => {
    warmSounds();
  }, []);

  if ((!fontsLoaded && !fontError) || !hydrated) return null;

  return (
    // Keyed on the theme: when the system switches between light and dark, the tree remounts so every inline
    // colour (read from `colors` while rendering) is recomputed. Persisted data and the session are untouched.
    <SafeAreaProvider key={scheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
        <Stack.Protected guard={ready}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="quiz" />
          <Stack.Screen name="lesson" />
          {/* Opened from the floating Professor Ollie: slides up from the bottom while the screen itself fades and scales its content in. */}
          <Stack.Screen name="tutor" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="scanner" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="paper-results" />
          <Stack.Screen name="mistakes" />
          <Stack.Screen name="practice-topic" />
          <Stack.Screen name="premium" />
          <Stack.Screen name="academic-profile" />
          <Stack.Screen name="change-path" />
          <Stack.Screen name="paywall" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
        </Stack.Protected>
        <Stack.Protected guard={!ready}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
