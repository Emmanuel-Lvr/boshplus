import { useUser } from '@clerk/expo';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { deleteAccount, logOut } from '@/auth/accountActions';
import { ActionRow, Group, InfoRow, ToggleRow } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { syncNow } from '@/sync';
import { describeBackup } from '@/sync/describe';
import { useSyncStore } from '@/sync/state';

/** "The time now", refreshed every half minute and whenever a backup finishes, so "backed up 3 min ago" stays true. */
function useNow(refreshKey: unknown): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const every = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [refreshKey]);
  return now;
}

const hasChats = () => Object.values(useTutorStore.getState().chats).some((list) => (list?.length ?? 0) > 0);

/** The signed-in student's account: how safe their progress is, the chat backup, logging out, and deleting everything. */
export function AccountCard() {
  const { user } = useUser();
  const t = useT();
  const email = useUserStore((s) => s.email) ?? user?.primaryEmailAddress?.emailAddress ?? null;
  const syncChats = useSettingsStore((s) => s.syncChats);
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const now = useNow(lastSyncedAt);
  const [busy, setBusy] = useState(false);

  const working = status === 'syncing';
  const problem = status === 'offline' || status === 'error';

  const runLogOut = async (anyway: boolean) => {
    setBusy(true);
    const outcome = await logOut({ anyway });
    setBusy(false);
    if (outcome === 'not-saved') {
      haptic.warning();
      Alert.alert(t('account.notSavedTitle'), t('account.notSavedBody'), [
        { text: t('account.stayLoggedIn'), style: 'cancel' },
        { text: t('account.logOutAnyway'), style: 'destructive', onPress: () => void runLogOut(true) },
      ]);
    } else if (outcome === 'failed') {
      Alert.alert(t('account.logOutFailed'), t('account.tryAgain'));
    }
  };

  const confirmLogOut = () => {
    haptic.warning();
    const chatsStayHere = hasChats() && !syncChats;
    Alert.alert(
      t('account.logOutTitle'),
      chatsStayHere ? t('account.logOutChats') : t('account.logOutBody'),
      [
        { text: t('account.stay'), style: 'cancel' },
        { text: t('account.logOut'), style: 'destructive', onPress: () => void runLogOut(false) },
      ],
    );
  };

  const runDelete = async () => {
    setBusy(true);
    const outcome = await deleteAccount({ deleteLogin: user ? () => user.delete() : undefined });
    setBusy(false);
    if (!outcome.ok) {
      const offline = outcome.reason === 'offline';
      Alert.alert(offline ? t('account.noConnection') : t('account.deleteFailed'), offline ? t('account.deleteOffline') : t('account.deleteRetry'));
    } else if (outcome.loginRemoved) {
      Alert.alert(t('account.deleted'), t('account.deletedBody'));
    } else {
      Alert.alert(t('account.dataDeleted'), t('account.dataDeletedBody'));
    }
  };

  const confirmDelete = () => {
    haptic.warning();
    Alert.alert(t('account.deleteTitle'), t('account.deleteBody'), [
      { text: t('account.cancel'), style: 'cancel' },
      { text: t('account.delete'), style: 'destructive', onPress: () => void runDelete() },
    ]);
  };

  return (
    <>
      <Group label={t('account.backup')} note={t('account.backupNote')} index={0}>
        {email ? <InfoRow title={t('account.signedInAs')} value={email} /> : null}
        <ActionRow
          icon={problem ? 'cloud_off' : working ? 'cloud_sync' : 'cloud_done'}
          title={t('account.backUpNow')}
          detail={describeBackup(status, lastSyncedAt, now, t)}
          disabled={working}
          onPress={() => {
            haptic.tap();
            syncNow();
          }}
        />
        <ToggleRow
          icon="chat"
          tone="tertiary"
          title={t('account.backUpChats')}
          help={t('account.backUpChatsHelp')}
          value={syncChats}
          onChange={(value) => useSettingsStore.getState().setSyncChats(value)}
        />
      </Group>

      <Group label={t('account.session')} index={1}>
        <ActionRow icon="logout" title={busy ? t('account.wait') : t('account.logOut')} disabled={busy} onPress={confirmLogOut} />
      </Group>

      <Group label={t('account.danger')} note={t('account.dangerNote')} index={2}>
        <ActionRow icon="delete_forever" title={t('account.delete')} danger disabled={busy} onPress={confirmDelete} />
      </Group>
    </>
  );
}
