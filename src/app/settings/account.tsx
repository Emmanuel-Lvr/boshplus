import { accountsEnabled } from '@/auth/config';
import { AccountCard } from '@/components/profile/AccountCard';
import { ActionRow, Group, SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { Alert } from 'react-native';
import { useSessionStore } from '@/store/session';

/** Account & backup: how safe the student's progress is, the chat backup, logging out and deleting the account. */
export default function AccountSettings() {
  const t = useT();
  return (
    <SettingsPage title={t('settings.rowAccount')} crumb={t('settings.crumb')}>
      {accountsEnabled ? (
        <AccountCard />
      ) : (
        <Group label="Session" note="Your progress stays saved on this device. Log back in with the same email to continue.">
          <ActionRow
            icon="logout"
            art="icon-logout"
            title="Log out"
            onPress={() => {
              haptic.warning();
              Alert.alert('Log out?', 'Your progress stays saved on this device. Log back in with the same email to continue.', [
                { text: 'Stay', style: 'cancel' },
                { text: 'Log out', style: 'destructive', onPress: () => useSessionStore.getState().signOut() },
              ]);
            }}
          />
        </Group>
      )}
    </SettingsPage>
  );
}
