import { Alert } from 'react-native';

import { t } from '@/i18n';
import { useSettingsStore } from '@/store/settings';

/**
 * Resolves true once the student has agreed that AI features send their questions, photos and voice notes to our
 * server and Google's Gemini. Asks the first time; remembered afterwards (and can be withdrawn in Profile).
 */
export function ensureAiConsent(): Promise<boolean> {
  if (useSettingsStore.getState().aiConsent) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert(
      t('consent.title'),
      t('consent.body'),
      [
        { text: t('consent.no'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('consent.yes'),
          onPress: () => {
            useSettingsStore.getState().setAiConsent(true);
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
