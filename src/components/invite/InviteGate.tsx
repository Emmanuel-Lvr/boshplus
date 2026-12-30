import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { useReauth } from '@/components/community/parts';
import { SoftState } from '@/components/exam-centre/ExamParts';
import { Btn } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useT } from '@/i18n';
import type { InviteOutcome } from '@/invite/store';
import type { InviteState } from '@/invite/types';

/** Shows a page once the student's code is known; until then, plainly why it is not. */
export function InviteGate({ state, outcome, onRetry, children }: { state: InviteState | null; outcome: InviteOutcome | null; onRetry: () => void; children: (state: InviteState) => ReactNode }) {
  const t = useT();
  const router = useRouter();
  const signIn = useReauth();
  if (state) return children(state);
  if (!outcome || outcome === 'updated') {
    return (
      <View style={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={soft().ink} accessibilityLabel={t('invite.title')} />
      </View>
    );
  }
  if (outcome === 'signed-out') {
    return (
      <SoftState image={images.wave} title={t('invite.signIn')} body={t('invite.signInBody')}>
        <Btn tone="violet" label={t('invite.logIn')} onPress={signIn} />
      </SoftState>
    );
  }
  if (outcome === 'unavailable') {
    return (
      <SoftState image={images.sleepy} title={t('invite.closed')} body={t('invite.closedBody')}>
        <Btn tone="violet" label={t('community.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </SoftState>
    );
  }
  return (
    <SoftState image={images.offline} title={t('invite.offline')} body={t('invite.offlineBody')}>
      <Btn tone="violet" label={t('invite.again')} onPress={onRetry} />
    </SoftState>
  );
}
