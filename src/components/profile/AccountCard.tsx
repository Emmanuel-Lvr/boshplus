import { useUser } from '@clerk/expo';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { deleteAccount, logOut } from '@/auth/accountActions';
import { ActionRow, Group, InfoRow, ToggleRow } from '@/components/settings/SettingsParts';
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
      Alert.alert('Your latest progress is not backed up', 'You may be offline, or the backup did not work. If you log out now, what you did since the last backup will be lost from your account.', [
        { text: 'Stay logged in', style: 'cancel' },
        { text: 'Log out anyway', style: 'destructive', onPress: () => void runLogOut(true) },
      ]);
    } else if (outcome === 'failed') {
      Alert.alert('Could not log out', 'Please try again.');
    }
  };

  const confirmLogOut = () => {
    haptic.warning();
    const chatsStayHere = hasChats() && !syncChats;
    Alert.alert(
      'Log out?',
      chatsStayHere
        ? 'Your progress is saved to your account. Your AI chats are only on this phone, so they will be deleted when you log out. Turn on "Back up my chats" first to keep them.'
        : 'Your progress is saved to your account. Log back in on any phone to continue.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Log out', style: 'destructive', onPress: () => void runLogOut(false) },
      ],
    );
  };

  const runDelete = async () => {
    setBusy(true);
    const outcome = await deleteAccount({ deleteLogin: user ? () => user.delete() : undefined });
    setBusy(false);
    if (!outcome.ok) {
      Alert.alert(outcome.reason === 'offline' ? 'No connection' : 'Could not delete your account', outcome.reason === 'offline' ? 'Connect to the internet and try again. Nothing was deleted.' : 'Nothing was deleted. Please try again in a moment.');
    } else if (outcome.loginRemoved) {
      Alert.alert('Account deleted', 'Your account and everything saved in it have been deleted.');
    } else {
      Alert.alert('Your data is deleted', 'Everything saved in your account has been deleted. Your login (email address) could not be removed automatically; contact support to have it removed too.');
    }
  };

  const confirmDelete = () => {
    haptic.warning();
    Alert.alert('Delete your account?', 'This permanently deletes your account and all your progress, mistakes and backed-up chats, from our servers and from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete my account', style: 'destructive', onPress: () => void runDelete() },
    ]);
  };

  return (
    <>
      <Group label="Backup" note="Your progress is saved to your account, so it comes with you to a new phone." index={0}>
        {email ? <InfoRow title="Signed in as" value={email} /> : null}
        <ActionRow
          icon={problem ? 'cloud_off' : working ? 'cloud_sync' : 'cloud_done'}
          title="Back up now"
          detail={describeBackup(status, lastSyncedAt, now)}
          disabled={working}
          onPress={() => {
            haptic.tap();
            syncNow();
          }}
        />
        <ToggleRow
          icon="chat"
          tone="tertiary"
          title="Back up my chats"
          help="Keeps your Professor Ollie chats in your account so they come with you to a new phone. Chats can hold personal details, so this stays off unless you turn it on."
          value={syncChats}
          onChange={(value) => useSettingsStore.getState().setSyncChats(value)}
        />
      </Group>

      <Group label="Session" index={1}>
        <ActionRow icon="logout" title={busy ? 'Please wait...' : 'Log out'} disabled={busy} onPress={confirmLogOut} />
      </Group>

      <Group label="Danger zone" note="Deleting removes your account and everything saved in it, from our servers and from this phone. This cannot be undone." index={2}>
        <ActionRow icon="delete_forever" title="Delete my account" danger disabled={busy} onPress={confirmDelete} />
      </Group>
    </>
  );
}
