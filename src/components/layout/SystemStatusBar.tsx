import { StatusBar, type StatusBarStyle } from 'expo-status-bar';
import { Platform, StatusBar as RNStatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The status bar's icon colour. Normally "auto" (dark icons on the light app, light on dark). But some Android phones (itel,
 * Tecno, Infinix, Xiaomi with their notch setting on) refuse to let an app draw under the camera cutout: they paint the status
 * bar area black and start the app below it, so the app gets no top inset. Dark icons on that black strip are invisible
 * (only a coloured battery shows), so light icons are used there.
 */
export function statusBarStyleFor(os: string, insetTop: number, statusBarHeight: number | undefined): StatusBarStyle {
  const letterboxed = os === 'android' && (statusBarHeight ?? 0) > 0 && insetTop < (statusBarHeight ?? 0) / 2;
  return letterboxed ? 'light' : 'auto';
}

/** The app's one status bar, with the colour of its icons worked out from where the phone lets the app draw. */
export function SystemStatusBar() {
  const insets = useSafeAreaInsets();
  return <StatusBar style={statusBarStyleFor(Platform.OS, insets.top, RNStatusBar.currentHeight ?? undefined)} />;
}
