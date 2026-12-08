import { Alert, Linking } from 'react-native';

import { useT } from '@/i18n';
import { enablePushAlerts, stopPushForThisPhone } from '@/push';
import { remindersSupported } from '@/reminders';
import { useSettingsStore } from '@/store/settings';

import { ToggleRow } from './SettingsParts';

/**
 * "Alerts about your questions": the phone buzzes when someone replies or chooses the student's answer. Switching it on asks the
 * phone for permission (the first time); if that is refused the switch stays off and the student is told how to allow it.
 */
export function PushAlertsRow() {
  const t = useT();
  const on = useSettingsStore((s) => s.pushAlerts);
  if (!remindersSupported) return null;

  const change = async (next: boolean) => {
    if (!next) {
      useSettingsStore.getState().setPushAlerts(false);
      void stopPushForThisPhone();
      return;
    }
    if ((await enablePushAlerts()) === 'granted') {
      useSettingsStore.getState().setPushAlerts(true);
      return;
    }
    Alert.alert(t('settings.notifBlockedTitle'), t('settings.notifBlockedBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      { text: t('settings.openPhoneSettings'), onPress: () => void Linking.openSettings().catch(() => {}) },
    ]);
  };

  return <ToggleRow icon="forum" art="alert-reply" tone="primary" title={t('settings.pushAlerts')} help={t('settings.pushAlertsHelp')} value={on} onChange={(v) => void change(v)} />;
}
