/**
 * The web view the Code Playground runs and previews code in. It is a native module, so a build made before it was added
 * does not have it, and importing it there crashes the whole screen. Loading it lazily lets those builds say so instead.
 */
import { TurboModuleRegistry } from 'react-native';

type WebViewModule = typeof import('react-native-webview');

let cached: WebViewModule | null | undefined;

export function loadWebView(): WebViewModule | null {
  if (cached !== undefined) return cached;
  // Checked first: an error thrown while a module loads reaches Metro's red box before a try/catch here can stop it.
  if (!TurboModuleRegistry.get('RNCWebViewModule')) {
    cached = null;
    return cached;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('react-native-webview') as WebViewModule;
  } catch {
    cached = null;
  }
  return cached;
}

/** Said wherever code cannot run because the app build is older than the Code Playground. */
export const WEBVIEW_MISSING = 'Running code needs a newer build of the app. Rebuild the development build (npx expo run:ios), or install the latest release.';
