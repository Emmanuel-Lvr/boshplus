import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { softPage, SoftFoot, QuietLine, SoftRow } from '@/components/exam-centre/ExamParts';
import { CodeTiles, TILES_HOP, TILES_IN } from '@/components/invite/CodeTiles';
import { FriendTrack } from '@/components/invite/FriendTrack';
import { Gift, PaleRays, Pass } from '@/components/invite/GiftArt';
import { InviteGate } from '@/components/invite/InviteGate';
import { useRun, type Run } from '@/components/invite/run';
import { Btn, Ms, Row, T } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import { sendCheer, useInvite } from '@/invite/store';
import { useInvites } from '@/invite/useInvites';
import { haptic } from '@/lib/haptics';
import { longDate } from '@/lib/plain-date';
import { useSettingsStore } from '@/store/settings';

const OPEN_MS = 1500;

/** "Invite a friend" (canvas "BoshPlus Invite a friend + Mock Exam Day"): the reward, the student's code, this month's friends. */
export default function InviteScreen() {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { state, outcome, refresh } = useInvites();
  const opened = useInvite((s) => s.opened);
  const enter = useRun(TILES_IN, { auto: true, delay: 250 });
  const hop = useRun(TILES_HOP);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));
  const copy = async (code: string) => {
    await Clipboard.setStringAsync(code);
    haptic.success();
    hop.play();
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2200);
  };
  const waitingGift = state?.gift?.status === 'waiting' ? state.gift : null;
  // A gift that opened since the student last looked: it is waiting to be unwrapped.
  const wrapped = state ? [...(state.gift?.status === 'done' ? [{ id: state.gift.id, name: state.gift.name, avatar: state.gift.avatar }] : []), ...state.friends.filter((f) => f.status === 'done' && f.paid)].find((g) => !opened.includes(g.id)) : undefined;
  const full = !!state && state.month >= state.limit;

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        state ? (
          <SoftFoot style={{ gap: 6 }}>
            <Btn tone="gold" label={t('invite.whatsapp')} icon="send" onPress={() => router.push('/invite-message')} />
            <Row gap={10}>
              <Btn sm flex tone="lilac" label={t('invite.scan')} onPress={() => router.push('/invite-class')} />
              <Btn sm flex tone="lilac" label={t('invite.week')} onPress={() => router.push('/invite-week')} />
            </Row>
          </SoftFoot>
        ) : undefined
      }
    >
      <TopRow>
        <RoundBtn icon="arrow_back" label={t('community.back')} onPress={back} />
        <T k="h3" size={20} lh={26} w="900" center accessibilityRole="header" style={{ flex: 1 }}>
          {t('invite.title')}
        </T>
        {state ? <RoundBtn icon="qr_code_2" label={t('invite.scan')} onPress={() => router.push('/invite-class')} /> : <View style={{ width: 44 }} />}
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <InviteHero />
        <InviteGate state={state} outcome={outcome} onRetry={() => void refresh()}>
          {(known) => (
            <>
              {wrapped || waitingGift ? (
                <SoftCard style={{ paddingVertical: 4 }}>
                  <SoftRow
                    first
                    pic={<StudentAvatar id={(wrapped ?? waitingGift)?.avatar} size={46} />}
                    title={wrapped ? t('invite.homeReady') : t('invite.homeWaiting', { name: waitingGift?.name ?? t('invite.friendFallback') })}
                    sub={wrapped ? t('invite.homeReadyBody', { name: wrapped.name ?? t('invite.friendFallback') }) : t('invite.homeWaitingBody')}
                    onPress={() => router.push({ pathname: '/invite-gift', params: { id: (wrapped ?? waitingGift)?.id ?? '' } })}
                  />
                </SoftCard>
              ) : null}
              <SoftCard>
                <Row gap={8} between style={{ marginBottom: 10 }}>
                  <T k="h3" size={18} lh={24} w="900" accessibilityRole="header">
                    {t('invite.yourCode')}
                  </T>
                  <CopyButton done={copied} onPress={() => void copy(known.code)} />
                </Row>
                <CodeTiles code={known.code} enter={enter} hop={hop} />
              </SoftCard>
              <FriendTrack state={known} onCheer={(id) => sendCheer(id, 2)} />
              {full ? <QuietLine art="ui-crown">{`${t('invite.full', { n: known.limit })} ${t('invite.fullBody', { date: longDate(known.resets, language) })}`}</QuietLine> : <QuietLine art="premium">{t('invite.premiumNote')}</QuietLine>}
              {known.canEnter ? <Btn sm tone="lilac" label={t('invite.haveCode')} onPress={() => router.push('/gift-code')} /> : null}
            </>
          )}
        </InviteGate>
      </View>
    </Screen>
  );
}

function CopyButton({ done, onPress }: { done: boolean; onPress: () => void }) {
  const t = useT();
  const s = soft();
  const fg = done ? s.doneInk : s.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={done ? t('invite.copied') : t('invite.copy')} hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ height: 36, paddingHorizontal: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: s.wash, opacity: pressed ? 0.6 : 1 }}>
          <Ms name={done ? 'check' : 'content_copy'} size={18} color={fg} />
          <T w="900" size={14} lh={18} color={fg}>
            {done ? t('invite.copied') : t('invite.copy')}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** The violet card: the lid lifts once and two passes rise out of the gift, one for each friend. */
function InviteHero() {
  const t = useT();
  const run = useRun(OPEN_MS, { auto: true, delay: 350 });
  const lid = useAnimatedStyle(() => {
    const v = run.t.value;
    return { transform: [{ translateX: kf(v, OPEN_MS, [[8, 0], [45, 33]], EASE.back) }, { translateY: kf(v, OPEN_MS, [[8, 0], [22, -26], [45, 6]], EASE.inOut) }, { rotate: `${kf(v, OPEN_MS, [[8, 0], [45, 52]], EASE.back)}deg` }] };
  });
  const box = useAnimatedStyle(() => ({ transform: [{ scaleY: kf(run.t.value, OPEN_MS, [[0, 1], [8, 0.92], [22, 1.05], [36, 1]], EASE.inOut) }] }));
  const rays = useAnimatedStyle(() => ({ opacity: kf(run.t.value, OPEN_MS, [[20, 0], [60, 1]]), transform: [{ rotate: `${kf(run.t.value, OPEN_MS, [[20, -40], [100, 0]], EASE.out)}deg` }, { scale: kf(run.t.value, OPEN_MS, [[20, 0.5], [70, 1]], EASE.out) }] }));
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${t('invite.heroTitle')}. ${t('invite.heroBody')}`} style={{ minHeight: 166, borderRadius: 24, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6', overflow: 'hidden', padding: 18, justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', right: -66, top: -44 }, rays]}>
        <PaleRays size={260} opacity={0.14} />
      </Animated.View>
      <View style={{ width: '56%', gap: 6 }}>
        <T size={25} lh={30} w="900" color="#ffffff">
          {t('invite.heroTitle')}
        </T>
        <T size={15} lh={21} w="700" color="#ffffff">
          {t('invite.heroBody')}
        </T>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', right: 38, bottom: 8, width: 96, height: 150 }}>
        <PassUp run={run} dx={-26} dy={10} turn={-10} at={26} />
        <PassUp run={run} dx={14} dy={-14} turn={8} at={36} />
        <Animated.View style={[{ position: 'absolute', bottom: 0, left: 0, transformOrigin: 'bottom' }, box]}>
          <Gift size={96} lid={lid} />
        </Animated.View>
      </View>
    </View>
  );
}

function PassUp({ run, dx, dy, turn, at }: { run: Run; dx: number; dy: number; turn: number; at: number }) {
  const style = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, OPEN_MS, [[at, 0], [at + 4, 1]]), transform: [{ translateX: kf(v, OPEN_MS, [[at, 0], [at + 45, dx]], EASE.back) }, { translateY: kf(v, OPEN_MS, [[at, 60], [at + 45, dy]], EASE.back) }, { rotate: `${kf(v, OPEN_MS, [[at, 0], [at + 45, turn]], EASE.back)}deg` }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 24, top: 18 }, style]}>
      <Pass days="+3" width={64} />
    </Animated.View>
  );
}
