import { PushAlertsRow } from '@/components/settings/PushAlertsRow';
import { RemindersRows } from '@/components/settings/RemindersRows';
import { useRouter } from 'expo-router';

import { images } from '@/assets';
import { Btn, Note } from '@/components/kit';
import { Group, SettingsHero, SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { remindersSupported } from '@/reminders';
import { Text } from '@/components/ui/Text';

/** Alerts & reminders: the daily study reminder, the streak alert, and phone alerts about the student's questions. */
export default function AlertsSettings() {
  const t = useT();
  const router = useRouter();
  return (
    <SettingsPage title={t('settings.rowAlerts')} crumb={t('settings.crumb')}>
      <SettingsHero tone="orange" picture={images.streak} kicker={t('settings.alertExampleKicker')} title={t('settings.alertExampleTitle')} body={t('settings.alertExampleBody')} />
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
      <Note icon="info">{t('settings.alertPermission')}</Note>
      <Btn sm tone="soft" icon="inbox" label={t('settings.openInbox')} onPress={() => router.push('/notifications')} />
    </SettingsPage>
  );
}
