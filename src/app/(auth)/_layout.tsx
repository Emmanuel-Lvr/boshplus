import { Stack } from 'expo-router';

/** Onboarding always starts at the Ollie intro, whichever auth route the app first resolves to. */
export const unstable_settings = { initialRouteName: 'journey' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#ffffff' }, animation: 'slide_from_right' }} />;
}
