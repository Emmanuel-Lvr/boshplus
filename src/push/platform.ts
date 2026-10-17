import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The only file that talks to expo-notifications for phone alerts. Loaded on demand and only on a phone, so the web build and
 * the server never touch native code, and tests swap in a fake with the same shape (see reminders/platform.ts).
 */

export interface PushPlatform {
  /** This phone's Expo push token, or null when it cannot have one (web, a simulator, no permission, no project id). Never asks for permission. */
  token: () => Promise<string | null>;
  /** Calls `handler` with the discussion the student tapped an alert for. Returns how to stop listening. */
  onOpen: (handler: (postId: string | null) => void) => () => void;
  /** Calls `handler` when an alert arrives while the app is open. Returns how to stop listening. */
  onArrive: (handler: () => void) => () => void;
  os: 'ios' | 'android' | null;
}

type Notifications = typeof import('expo-notifications');

async function load(): Promise<Notifications> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications');
}

const CHANNEL = 'forum';
let channelReady = false;

/** Pulls the post id out of an alert's data, accepting nothing but a string. */
export const postIdOf = (data: unknown): string | null => {
  const id = (data as { postId?: unknown } | null | undefined)?.postId;
  return typeof id === 'string' && id.length > 0 && id.length <= 64 ? id : null;
};

export const pushPlatform: PushPlatform = {
  os: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null,

  token: async () => {
    if (Platform.OS === 'web') return null;
    try {
      const n = await load();
      const status = await n.getPermissionsAsync();
      if (!status.granted && status.ios?.status !== n.IosAuthorizationStatus.PROVISIONAL && status.ios?.status !== n.IosAuthorizationStatus.AUTHORIZED) return null;
      if (Platform.OS === 'android' && !channelReady) {
        await n.setNotificationChannelAsync(CHANNEL, { name: 'Community and news', importance: n.AndroidImportance.DEFAULT });
        channelReady = true;
      }
      const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
      if (!projectId) return null;
      return (await n.getExpoPushTokenAsync({ projectId })).data;
    } catch {
      // A simulator, or a phone that cannot reach Expo's service: no alerts for now, and the app carries on.
      return null;
    }
  },

  onOpen: (handler) => {
    if (Platform.OS === 'web') return () => undefined;
    let sub: { remove: () => void } | null = null;
    let stopped = false;
    void load().then((n) => {
      if (stopped) return;
      sub = n.addNotificationResponseReceivedListener((r) => handler(postIdOf(r.notification.request.content.data)));
    });
    return () => {
      stopped = true;
      sub?.remove();
    };
  },

  onArrive: (handler) => {
    if (Platform.OS === 'web') return () => undefined;
    let sub: { remove: () => void } | null = null;
    let stopped = false;
    void load().then((n) => {
      if (stopped) return;
      sub = n.addNotificationReceivedListener(() => handler());
    });
    return () => {
      stopped = true;
      sub?.remove();
    };
  },
};
