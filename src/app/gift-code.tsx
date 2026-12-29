import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { softPage, SoftState } from '@/components/exam-centre/ExamParts';
import { CodeEntry } from '@/components/invite/CodeEntry';
import { Btn } from '@/components/kit';
import { TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { useT, type StringKey } from '@/i18n';
import { redeemCode, useInvite } from '@/invite/store';
import type { RedeemProblem } from '@/invite/types';
import { haptic } from '@/lib/haptics';

type Problem = RedeemProblem | 'offline';

const LOOK: Record<Problem, { image: number; title: StringKey; body: StringKey; action: StringKey }> = {
  unknown: { image: images.oops, title: 'invite.unknown', body: 'invite.unknownBody', action: 'invite.typeAgain' },
  own: { image: images.thinking, title: 'invite.own', body: 'invite.ownBody', action: 'invite.sendMine' },
  not_new: { image: images.wave, title: 'invite.notNew', body: 'invite.notNewBody', action: 'invite.seeMine' },
  offline: { image: images.offline, title: 'invite.offline', body: 'invite.offlineBody', action: 'invite.again' },
};

/** A friend's code for an account that already exists, and the plain reason when a code cannot be used. */
export default function GiftCodeScreen() {
  const t = useT();
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  // A code from sign-up that the server refused is explained here too.
  const left = useInvite((s) => s.problem);
  const [problem, setProblem] = useState<Problem | null>(left);
  const [busy, setBusy] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/invite'));

  if (problem) {
    const look = LOOK[problem];
    const act = () => {
      useInvite.getState().clearProblem();
      if (problem === 'own') router.replace('/invite-message');
      else if (problem === 'not_new') router.replace('/invite');
      else setProblem(null);
    };
    return (
      <Screen tabBar={false} bottomPad={24} {...softPage()}>
        <TitleRow title={t('invite.haveCode')} onBack={back} label={t('community.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={look.image} title={t(look.title)} body={t(look.body)}>
            <Btn tone="violet" label={t(look.action)} onPress={act} />
          </SoftState>
        </View>
      </Screen>
    );
  }
  return (
    <CodeEntry
      title={t('invite.haveCode')}
      start={code}
      busy={busy}
      onSkip={back}
      onTake={async (p) => {
        setBusy(true);
        const answer = await redeemCode(p.code);
        setBusy(false);
        if (answer === 'ok') {
          haptic.success();
          router.replace('/invite-gift');
        } else setProblem(answer === 'unknown' || answer === 'own' || answer === 'not_new' ? answer : 'offline');
      }}
    />
  );
}
