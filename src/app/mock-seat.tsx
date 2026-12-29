import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useRun, type Run } from '@/components/invite/run';
import { QuietLink, SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { TickDot } from '@/components/mock/MockArt';
import { MockEmpty } from '@/components/mock/MockGate';
import { PaperRows } from '@/components/mock/PaperRows';
import { SEAT_MS, SeatRoom, Ticket } from '@/components/mock/SeatRoom';
import { EASE, kf, useAfter } from '@/components/moments/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { mockApi } from '@/mock/api';
import { useMe } from '@/mock/me';
import { syncMockReminders } from '@/mock/reminders';
import { canBook, currentPaper, daysUntil, myPapers, phaseOf, type SitView } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockDay } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { useSettingsStore } from '@/store/settings';

/** The student's desk and ticket. Right after booking, the room fills and the ticket prints. */
export default function MockSeatScreen() {
  const { day, sits, now, outcome, refresh } = useMockDay();
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  if (!day) return <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
  return day.seat ? <Seat day={day} sits={sits} now={now} fresh={fresh === '1'} refresh={refresh} /> : <Redirect href="/mock-day" />;
}

function Seat({ day, sits, now, fresh, refresh }: { day: MockDay; sits: Record<string, SitView>; now: number; fresh: boolean; refresh: () => Promise<unknown> }) {
  const t = useT();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const packs = useMock((s) => s.packs);
  const me = useMe();
  const [play] = useState(fresh);
  const run = useRun(SEAT_MS, { auto: play, delay: 350 });
  const [reminds, setReminds] = useState<'on' | 'off' | 'unsupported' | null>(null);
  useEffect(() => {
    void syncMockReminders().then(setReminds);
  }, [now]);
  useAfter(play, 350 + SEAT_MS * 0.4, () => haptic.tap());
  useAfter(play, 350 + SEAT_MS * 0.885, () => {
    haptic.success();
    playSound('bonus');
  });

  const papers = myPapers(day);
  const saved = papers.every((p) => packs[p.id] || sits[p.id]);
  const left = daysUntil(day.day, now);
  const current = currentPaper(day, now, sits);
  const phase = current ? phaseOf(current, now, sits[current.id]) : null;
  const live = phase === 'waiting' || phase === 'doors';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/past-questions'));

  const cancel = () =>
    void mockApi
      .cancel(day.id)
      .then(refresh)
      .then(back)
      .catch(() => Alert.alert(t('mock.cancelSeat'), t('mock.failed')));
  const change = () =>
    Alert.alert(t('mock.changeTitle'), t('mock.changeBody'), [
      { text: t('mock.changePapers'), onPress: () => router.push('/mock-day') },
      ...(Object.keys(sits).length === 0 ? [{ text: t('mock.cancelSeat'), style: 'destructive' as const, onPress: cancel }] : []),
      { text: t('mock.keepSeat'), style: 'cancel' },
    ]);

  return (
    <Screen
      tabBar={false}
      bottomPad={16}
      {...softPage()}
      footer={
        left >= 0 && current ? (
          <SoftFoot style={{ gap: 6 }}>
            {phase === 'sitting' ? (
              <Btn tone="gold" label={t('mock.continuePaper')} onPress={() => router.push({ pathname: '/mock-paper', params: { paper: current.id } })} />
            ) : live ? (
              <Btn tone="gold" label={t('mock.waitingRoom')} onPress={() => router.push({ pathname: '/mock-wait', params: { paper: current.id } })} />
            ) : (
              <Btn tone="gold" label={left > 0 ? t('mock.readyIn', { n: left }) : t('mock.readyToday')} onPress={() => router.push('/mock-ready')} />
            )}
            <Row gap={10}>
              <Btn sm flex tone="lilac" label={t('mock.inviteFriend')} onPress={() => router.push('/invite')} />
              <Btn sm flex tone="lilac" label={t('mock.checkShort')} onPress={() => router.push('/mock-check')} />
            </Row>
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('mock.yourSeat')} icon="close" onBack={back} label={t('mock.close')} />
      <View style={{ paddingHorizontal: 16 }}>
        <SeatRoom seat={day.seat!} width={width - 32} avatar={me.avatar} run={run} />
        <Ticket day={day} papers={papers} seat={day.seat!.seat} name={me.name} avatar={me.avatar} language={language} run={run} />
        {left <= 0 ? (
          <View style={{ marginTop: 14 }}>
            <PaperRows day={day} papers={papers} sits={sits} now={now} />
          </View>
        ) : null}
        <Row gap={10} style={{ marginTop: 12, alignItems: 'stretch' }}>
          <Ok run={run} i={0} ok={saved} label={saved ? t('mock.papersSaved') : t('mock.papersSaving')} />
          <Ok run={run} i={1} ok={reminds === 'on' || reminds === null} label={reminds === 'on' || reminds === null ? t('mock.remindsOn') : t('mock.remindsOff')} onPress={() => router.push('/mock-check')} />
        </Row>
        {day.papers.some((p) => canBook(p, now)) ? <QuietLink label={t('mock.change')} color={soft().ink} onPress={change} /> : null}
      </View>
    </Screen>
  );
}

function Ok({ run, i, ok, label, onPress }: { run: Run; i: number; ok: boolean; label: string; onPress?: () => void }) {
  const p = kp();
  const at = 88 + i * 3;
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, SEAT_MS, [[at, 0], [at + 6, 1]]), transform: [{ translateY: kf(run.t.value, SEAT_MS, [[at, 14], [at + 8, 0]], EASE.back) }] }));
  return (
    <Animated.View style={[{ flex: 1 }, style]}>
      <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} accessibilityLabel={label} style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 16, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}`, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {ok ? <TickDot size={24} /> : <ArtIcon name="ui-hint" size={26} />}
          <T size={14} lh={18} w="800" style={{ flex: 1 }}>
            {label}
          </T>
        </View>
      </Pressable>
    </Animated.View>
  );
}
