import '../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSessionStore } from '@/store/session';
import { FONT_ASSETS } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const signedIn = useSessionStore((s) => s.signedIn);
  const hydrated = useSessionStore((s) => s.hydrated);

  useEffect(() => {
    if ((fontsLoaded || fontError) && hydrated) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError, hydrated]);

  if ((!fontsLoaded && !fontError) || !hydrated) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fcf8ff' } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="quiz" />
          <Stack.Screen name="lesson" />
          <Stack.Screen name="tutor" />
          <Stack.Screen name="scanner" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="past-questions" />
          <Stack.Screen name="paper-results" />
          <Stack.Screen name="mistakes" />
          <Stack.Screen name="premium" />
          <Stack.Screen name="paywall" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </SafeAreaProvider>
  );
}
