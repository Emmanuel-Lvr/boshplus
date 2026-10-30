import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

export type Notifications = typeof import('expo-notifications');

/**
 * expo-notifications, loaded on first use (never at start-up: the web build and the server render this code too), or null
 * where it cannot work: the web, and Expo Go on Android, which has not shipped the module's native side since SDK 53. Loading
 * it there is not just an error to catch: Metro reports the failed native module as an uncaught error first. Reminders,
 * phone alerts and Study Room alerts treat null as "not supported here", as they do on the web.
 */
export async function loadNotifications(): Promise<Notifications | null> {
  if (Platform.OS === 'web' || (Platform.OS === 'android' && isRunningInExpoGo())) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications');
  } catch {
    return null;
  }
}
