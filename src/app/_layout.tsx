import '../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AppState, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountsRoot, useAccountsStatus } from '@/auth/AccountsRoot';
import { SystemStatusBar } from '@/components/layout/SystemStatusBar';
import { AppMomentHost } from '@/components/moments/host';
import { PremiumMomentHost } from '@/components/moments/PremiumUnlock';
import { SplashHandoff } from '@/components/ui/SplashHandoff';
import { markTouch } from '@/lib/activity';
import { warmSounds } from '@/lib/sounds';
import { startReminders } from '@/reminders';
import { startWidgets } from '@/widgets';
import { useAcademicStore } from '@/store/academic';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { startInvites } from '@/invite/keep-fresh';
import { startMockDay } from '@/mock/keep-fresh';
import { startPush } from '@/push';
import { useUserStore } from '@/store/user';
import { colors, FONT_ASSETS } from '@/theme';

SplashScreen.preventAutoHideAsync();

/** How long the splash screen waits for the login service before showing the app anyway (a phone with no signal). */
const ACCOUNTS_WAIT_MS = 4000;

export default function RootLayout() {
  // The login service mounts first and on its own: it has to start before the app is allowed to show, and it never waits for fonts.
  return (
    <AccountsRoot>
      <RootStack />
    </AccountsRoot>
  );
}

function RootStack() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const scheme = useColorScheme();
  const sessionHydrated = useSessionStore((s) => s.hydrated);
  const academicHydrated = useAcademicStore((s) => s.hydrated);
  const onboardingHydrated = useOnboardingStore((s) => s.hydrated);
  const signedIn = useSessionStore((s) => s.signedIn);
  const hasProfile = useAcademicStore((s) => s.profile !== null);
  // With accounts, wait until the login service knows who is signed in (or has had its few seconds), so the app never
  // flashes the wrong screen first. Without accounts this is true at once.
  const accountsLoaded = useAccountsStatus((s) => s.loaded);
  const [accountsWaitOver, setAccountsWaitOver] = useState(false);
  const accountsSettled = accountsLoaded || accountsWaitOver;
  const hydrated = sessionHydrated && academicHydrated && onboardingHydrated && accountsSettled;
  // The app proper needs a signed-in student AND an academic profile: without one there is no path to show.
  const ready = signedIn && hasProfile;

  useEffect(() => {
    const id = setTimeout(() => setAccountsWaitOver(true), ACCOUNTS_WAIT_MS);
    return () => clearTimeout(id);
  }, []);

  // The native splash is plain white; once the fonts are in, the animated splash (drawn in the same white) takes over and
  // keeps covering the app while stored data and the login service finish loading.
  const fontsReady = fontsLoaded || !!fontError;
  const appShown = fontsReady && hydrated;
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync();
  }, [fontsReady]);

  // The app still opens when a font fails to load (icons then draw as empty boxes): say why, so it is not a silent mystery.
  useEffect(() => {
    if (fontError) console.warn(`[fonts] a font failed to load, so some text or icons may look wrong: ${fontError.message}`);
  }, [fontError]);

  // A moment after launch, not during it: on Android each sound is its own player, and nine of them made while the first
  // screen draws slow a budget phone's start. Nothing plays a sound that early anyway.
  useEffect(() => {
    const id = setTimeout(warmSounds, 2000);
    return () => clearTimeout(id);
  }, []);

  // A missed day is covered by a streak freeze when the student has one (see src/lib/streak-freeze.ts): checked once the
  // student's data is loaded and again each time the app comes back to the front, which is when a new day is noticed.
  useEffect(() => {
    if (!hydrated || !ready) return;
    const cover = () => useUserStore.getState().applyStreakFreeze();
    cover();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && cover());
    return () => sub.remove();
  }, [hydrated, ready]);

  // Phone alerts about the student's questions: registered while signed in, tapping one opens its discussion.
  useEffect(() => (ready ? startPush() : undefined), [ready]);

  // A friend's gift: the code from sign-up is handed in, and a finished lesson opens it.
  useEffect(() => (hydrated && ready ? startInvites() : undefined), [hydrated, ready]);

  // Mock Exam Day: the locked papers come to the phone early, and answers given without signal are sent as soon as there is some.
  useEffect(() => (hydrated && ready ? startMockDay() : undefined), [hydrated, ready]);

  // Study reminders keep themselves matching the student's settings for as long as the app is running.
  useEffect(() => startReminders(), []);

  // The home-screen widget (iOS) keeps showing the student's real streak and next lesson.
  useEffect(() => startWidgets(), []);

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      {appShown ? <AppTree scheme={scheme} ready={ready} /> : null}
      <SplashHandoff fontsReady={fontsReady} appReady={appShown} />
    </View>
  );
}

/** The app itself, shown once fonts and stored data are loaded (the splash stays over it until it has played). */
function AppTree({ scheme, ready }: { scheme: ReturnType<typeof useColorScheme>; ready: boolean }) {
  return (
    // Keyed on the theme: when the system switches between light and dark, the tree remounts so every inline
    // colour (read from `colors` while rendering) is recomputed. Persisted data and the session are untouched.
    <SafeAreaProvider key={scheme}>
      {/* Every touch is noted (it only stores the time), so the study timer can tell a student who is studying from a phone left open. */}
      <View style={{ flex: 1 }} onTouchStart={() => markTouch()}>
      <SystemStatusBar />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.surface } }}>
        {/* Not ready (signed out, or no academic profile yet): onboarding, always from its first screen. */}
        <Stack.Protected guard={ready} redirectTo="/welcome">
          <Stack.Screen name="(tabs)" />
          {/* Right after sign-up: the player card saved and the setup XP paid. No swipe back to the sign-up form. */}
          <Stack.Screen name="you-are-in" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="quiz" />
          <Stack.Screen name="lesson" />
          <Stack.Screen name="search" options={{ animation: 'fade' }} />
          {/* Opened from the floating Professor Ollie: slides up from the bottom while the screen itself fades and scales its content in. */}
          <Stack.Screen name="tutor" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="tutor-history" />
          <Stack.Screen name="scanner" />
          <Stack.Screen name="feedback" />
          {/* A streak milestone: closed with its own button only, never by a stray swipe. */}
          <Stack.Screen name="streak-celebration" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="paper-results" />
          <Stack.Screen name="paper-fix" />
          <Stack.Screen name="paper-reader" />
          {/* The past-paper shelf: search, the sealed booklet before a sitting, the stamp after it, and the student's own paper. */}
          <Stack.Screen name="paper-search" options={{ animation: 'fade' }} />
          <Stack.Screen name="paper-sit" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="paper-done" options={{ animation: 'fade' }} />
          <Stack.Screen name="my-paper" />
          {/* SmartScan: one question in full, Ask AI on it, its diagram full screen, and search across scanned papers. */}
          <Stack.Screen name="smartscan-question" />
          <Stack.Screen name="smartscan-ask" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="smartscan-figure" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="smartscan-search" options={{ animation: 'fade' }} />
          <Stack.Screen name="smartscan-admin" />
          <Stack.Screen name="exam-paper" />
          <Stack.Screen name="exam" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exam-results" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exam-answers" />
          <Stack.Screen name="exam-create" />
          <Stack.Screen name="exam-writing" />
          <Stack.Screen name="study-library" />
          <Stack.Screen name="mistakes" />
          <Stack.Screen name="revise" />
          <Stack.Screen name="daily-question" />
          <Stack.Screen name="practice-topic" />
          <Stack.Screen name="premium" />
          <Stack.Screen name="academic-profile" />
          {/* The Study Tools toolbox (calculator, periodic table, converter, formulas, graphs, chemistry): its own stack, opened from Profile. */}
          <Stack.Screen name="study-tools" />
          <Stack.Screen name="change-path" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="invite" />
          <Stack.Screen name="invite-message" />
          <Stack.Screen name="invite-class" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="invite-week" />
          <Stack.Screen name="mock-day" />
          <Stack.Screen name="mock-seat" />
          <Stack.Screen name="mock-ready" />
          <Stack.Screen name="mock-check" />
          <Stack.Screen name="mock-wait" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="mock-paper" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="mock-handed" options={{ animation: 'fade' }} />
          <Stack.Screen name="mock-reveal" options={{ animation: 'fade' }} />
          <Stack.Screen name="mock-result" options={{ animation: 'fade' }} />
          <Stack.Screen name="mock-everyone" />
          <Stack.Screen name="mock-plan" />
          <Stack.Screen name="mock-share" />
          <Stack.Screen name="invite-gift" />
          <Stack.Screen name="gift-code" />
          <Stack.Screen name="study-time" />
          <Stack.Screen name="study-plan" />
          <Stack.Screen name="discussion" />
          <Stack.Screen name="my-questions" />
          <Stack.Screen name="moderation" />
          <Stack.Screen name="explore" />
          <Stack.Screen name="api-management" />
          {/* The owner's Lesson Studio: drafts waiting for review, planning a subject, and one draft's review. */}
          <Stack.Screen name="lesson-studio" />
          <Stack.Screen name="lesson-studio-plan" />
          <Stack.Screen name="lesson-studio-review" />
          <Stack.Screen name="ask" options={{ animation: 'slide_from_bottom' }} />
          {/* A short Ollie celebration for the week's study goal or a best day, over Home. */}
          <Stack.Screen name="goal-celebration" options={{ presentation: 'transparentModal', animation: 'fade', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
          <Stack.Screen name="paywall" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
          <Stack.Screen name="rate-app" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
        </Stack.Protected>
        <Stack.Protected guard={!ready}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      {/* The Premium unlock moment, once the server turns Premium on while the app is open. */}
      {ready ? <PremiumMomentHost /> : null}
      <AppMomentHost />
      </View>
    </SafeAreaProvider>
  );
}
