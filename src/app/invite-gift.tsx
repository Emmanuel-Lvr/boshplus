import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { softPage, SoftState } from '@/components/exam-centre/ExamParts';
import { GiftOpened } from '@/components/invite/GiftOpened';
import { GiftWaiting } from '@/components/invite/GiftWaiting';
import { InviteGate } from '@/components/invite/InviteGate';
import { Btn } from '@/components/kit';
import { TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { useT } from '@/i18n';
import { useInvites } from '@/invite/useInvites';
import { syncNow } from '@/sync';
import { useProgress } from '@/store/user';

/** The gift: tied up until the first lesson is finished, then opened on screen. Also shows an inviter the gift a friend earned them. */
export default function InviteGiftScreen() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const lessonDone = useProgress().lessonIds.length > 0;
  const { state, outcome, refresh } = useInvites(lessonDone ? 5000 : undefined);
  const gift = state?.gift && (!id || state.gift.id === id) ? state.gift : null;
  const friend = !gift && id ? state?.friends.find((f) => f.id === id && f.status === 'done') : undefined;
  const waiting = gift?.status === 'waiting';
  // The lesson opens the gift once it reaches the account: send it now rather than at the next backup.
  useEffect(() => {
    if (waiting && lessonDone) syncNow();
  }, [lessonDone, waiting]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  if (gift?.status === 'waiting') return <GiftWaiting gift={gift} lessonDone={lessonDone} onBack={back} />;
  if (gift) return <GiftOpened id={gift.id} name={gift.name} avatar={gift.avatar} mine doneAt={gift.doneAt} onBack={back} />;
  if (friend) return <GiftOpened id={friend.id} name={friend.name} avatar={friend.avatar} doneAt={friend.doneAt ?? null} onBack={back} />;
  return (
    <Screen tabBar={false} bottomPad={24} {...softPage()}>
      <TitleRow title={t('invite.title')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16 }}>
        <InviteGate state={state} outcome={outcome} onRetry={() => void refresh()}>
          {() => (
            <SoftState image={images.friends} title={t('invite.askTitle')} body={t('invite.giftHow')}>
              <Btn tone="violet" label={t('invite.seeMine')} onPress={() => router.replace('/invite')} />
            </SoftState>
          )}
        </InviteGate>
      </View>
    </Screen>
  );
}
