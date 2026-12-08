import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { logOut } from '@/auth/accountActions';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';

/** "The time now", refreshed every half minute and whenever a backup finishes, so "backed up 3 min ago" stays true. */
export function useNow(refreshKey: unknown): number {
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

/**
 * Logging out, with the same checks everywhere it is offered (Account and the foot of Settings): it warns when chats would stay
 * on this phone, and offers "log out anyway" when the last changes could not be saved first.
 */
export function useConfirmLogOut() {
  const t = useT();
  const syncChats = useSettingsStore((s) => s.syncChats);
  const [busy, setBusy] = useState(false);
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

  return { confirm: confirmLogOut, busy };
}

