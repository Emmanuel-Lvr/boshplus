import { useLocalSearchParams, useRouter } from 'expo-router';

import { CodeEntry } from '@/components/invite/CodeEntry';
import { useT } from '@/i18n';
import { useInvite } from '@/invite/store';

/** "A friend invited me", from sign-up: the code is kept on the phone and handed in once the account exists. */
export default function FriendCodeScreen() {
  const t = useT();
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const pending = useInvite((s) => s.pending);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'));
  return (
    <CodeEntry
      title={t('invite.signUpLink')}
      start={code ?? pending?.code}
      onTake={(p) => {
        useInvite.getState().setPending(p);
        back();
      }}
      onSkip={() => {
        useInvite.getState().setPending(null);
        back();
      }}
    />
  );
}
