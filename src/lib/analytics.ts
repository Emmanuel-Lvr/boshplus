import { useSettingsStore } from '@/store/settings';

/**
 * Anonymous product analytics through PostHog. Does nothing unless EXPO_PUBLIC_POSTHOG_KEY is set AND the student
 * turned "Share anonymous usage statistics" on in Profile. Never send questions, photos, names or other personal data:
 * only event names and small counts or ids.
 */
type Client = { capture: (event: string, properties?: Record<string, string | number | boolean>) => void };
let client: Client | null | undefined;

async function load(): Promise<Client | null> {
  const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
  if (!key || !useSettingsStore.getState().analytics) return null;
  if (client === undefined) {
    try {
      const { PostHog } = await import('posthog-react-native');
      client = new PostHog(key, { host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com' }) as unknown as Client;
    } catch {
      client = null;
    }
  }
  return client;
}

export function track(event: string, properties?: Record<string, string | number | boolean>): void {
  void load()
    .then((c) => c?.capture(event, properties))
    .catch(() => {});
}
