import { PushAlertsRow } from '@/components/settings/PushAlertsRow';
import { RemindersRows } from '@/components/settings/RemindersRows';
import { Group, SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { remindersSupported } from '@/reminders';
import { Text } from '@/components/ui/Text';

/** Alerts & reminders: the daily study reminder, the streak alert, and phone alerts about the student's questions. */
export default function AlertsSettings() {
  const t = useT();
  return (
    <SettingsPage title={t('settings.rowAlerts')}>
      {remindersSupported ? (
        <>
          <RemindersRows />
          <Group label={t('settings.alertsCommunity')} index={1}>
            <PushAlertsRow />
          </Group>
        </>
      ) : (
        <Text variant="body-md" className="text-on-surface-variant">
          {t('settings.alertsNote')}
        </Text>
      )}
    </SettingsPage>
  );
}
