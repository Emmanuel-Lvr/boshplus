import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { ensureReminderPermission, remindersSupported } from '@/reminders';
import { formatReminderTime, REMINDER_TIMES } from '@/reminders/plan';
import { reminderPlatform, type ReminderPermission, type ReminderPlatform } from '@/reminders/platform';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

import { Block, Group, ToggleRow } from './SettingsParts';

/**
 * The study reminder, its time, and the streak alert, for the Study card in Settings. Turning either one on asks the phone
 * for permission to show notifications (the first time); if that is refused the switch stays off and the student is told
 * how to allow it. If it is allowed later or taken away in the phone's own settings, this notices when the student returns.
 */
export function RemindersRows({ platform = reminderPlatform }: { platform?: ReminderPlatform }) {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const reminders = useSettingsStore((s) => s.reminders);
  const reminderMinutes = useSettingsStore((s) => s.reminderMinutes);
  const streakAlert = useSettingsStore((s) => s.streakAlert);
  // What the phone says about notifications, as last asked. Only ever set from an answer, never directly from an effect.
  const [permission, setPermission] = useState<ReminderPermission | null>(null);

  const wanted = reminders || streakAlert;
  const phoneBlocks = wanted && permission === 'denied';
  const checkPhone = useCallback(() => {
    platform
      .permission()
      .then(setPermission)
      .catch(() => {});
  }, [platform]);

  useEffect(() => {
    checkPhone();
    // The student may have been to the phone's settings and come back.
    const sub = AppState.addEventListener('change', (state) => state === 'active' && checkPhone());
    return () => sub.remove();
  }, [checkPhone]);

  if (!remindersSupported) return null;

  const openPhoneSettings = () => void Linking.openSettings().catch(() => {});
  /** Switches a reminder on only once the phone has said yes. */
  const turnOn = async (apply: () => void) => {
    if ((await ensureReminderPermission(platform)) === 'granted') {
      setPermission('granted');
      apply();
      return;
    }
    haptic.warning();
    setPermission('denied');
    Alert.alert(t('settings.notifBlockedTitle'), t('settings.notifBlockedBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      { text: t('settings.openPhoneSettings'), onPress: openPhoneSettings },
    ]);
  };

  const { setReminders, setReminderMinutes, setStreakAlert } = useSettingsStore.getState();

  return (
    <Group label={t('settings.alertsGroup')} note={t('settings.alertsNote')} index={0}>
      <ToggleRow icon="alarm" art="ui-clock" tone="secondary" title={t('settings.reminder')} help={t('settings.reminderHelp')} value={reminders} onChange={(on) => (on ? void turnOn(() => setReminders(true)) : setReminders(false))} />
      {reminders ? (
        <Block>
          <Text variant="label-md" weight="700">
            {t('settings.reminderTime')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {REMINDER_TIMES.map((minutes) => {
              const on = minutes === reminderMinutes;
              const label = formatReminderTime(minutes, language);
              return (
                <Pressable
                  key={minutes}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    haptic.select();
                    setReminderMinutes(minutes);
                  }}
                  className="rounded-full px-3.5 py-2"
                  style={{ backgroundColor: on ? colors.primary : colors['surface-container-high'] }}
                >
                  <Text variant="label-md" weight="700" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Block>
      ) : null}
      <ToggleRow icon="local_fire_department" art="ui-streak" tone="secondary" title={t('settings.streakAlert')} help={t('settings.streakAlertHelp')} value={streakAlert} onChange={(on) => (on ? void turnOn(() => setStreakAlert(true)) : setStreakAlert(false))} />
      {wanted && phoneBlocks ? (
        <Pressable accessibilityRole="link" onPress={openPhoneSettings} className="gap-1 bg-error-container px-4 py-3">
          <Text variant="body-sm" className="text-on-error-container">
            {t('settings.notifBlockedHint')}
          </Text>
          <Text variant="label-md" weight="700" className="text-error">
            {t('settings.openPhoneSettings')}
          </Text>
        </Pressable>
      ) : null}
    </Group>
  );
}
