import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

/** The store BoshPlus is installed from, for the button's words. */
export const storeName = (): 'play' | 'appStore' => (Platform.OS === 'android' ? 'play' : 'appStore');

const ANDROID_PACKAGE = 'com.boshplus.app';

/**
 * Takes the student to rate BoshPlus: the store's own rating card inside the app where the phone has one (expo-store-review),
 * otherwise the store page. The module is loaded only here, so a development build made before it was added still opens
 * (it then falls back to the store page). Resolves to false when there was nowhere to go.
 */
export async function openStoreReview(): Promise<boolean> {
  try {
    const StoreReview = await import('expo-store-review');
    const url = StoreReview.storeUrl();
    if (url) {
      await Linking.openURL(Platform.OS === 'ios' ? `${url}${url.includes('?') ? '&' : '?'}action=write-review` : `${url}${url.includes('?') ? '&' : '?'}showAllReviews=true`);
      return true;
    }
    if ((await StoreReview.isAvailableAsync()) && (await StoreReview.hasAction())) {
      await StoreReview.requestReview();
      return true;
    }
  } catch {
    // No native module in this build, or the store said no: try the store page.
  }
  if (Platform.OS === 'android') {
    const pkg = Constants.expoConfig?.android?.package ?? ANDROID_PACKAGE;
    try {
      await Linking.openURL(`https://play.google.com/store/apps/details?id=${pkg}&showAllReviews=true`);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
