import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useRun } from '@/components/invite/run';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { MockEmpty, useToCentre } from '@/components/mock/MockGate';
import { LANDED, SEND_MS, SendScene } from '@/components/mock/SendScene';
import { useMayPlay, useAfter } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useOnline } from '@/lessons/online';
import { haptic } from '@/lib/haptics';
import { fullDate } from '@/lib/plain-date';
import { playSound } from '@/lib/sounds';
import { canBook, dateOf, hour, myPapers, subjectName, type SitView } from '@/mock/rules';
import { useMock } from '@/mock/store';
import { syncSit } from '@/mock/sync';
import type { MockDay, MockPaper } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { useSettingsStore } from '@/store/settings';

const RETRY_MS = 10_000;

/** After the paper: the answers fly off as soon as there is signal, and the receipt says when they arrived. */
export default function MockHandedScreen() {
  const { day, sits, now, outcome, refresh } = useMockDay();
  const { paper: id, fresh } = useLocalSearchParams<{ paper?: string; fresh?: string }>();
  if (!day) return <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
  const paper = day.papers.find((p) => p.id === id);
  const sit = paper ? sits[paper.id] : undefined;
  return paper && sit ? <Handed day={day} paper={paper} sit={sit} sits={sits} now={now} fresh={fresh === '1'} /> : <Redirect href="/mock-seat" />;
}

function Handed({ day, paper, sit, sits, now, fresh }: { day: MockDay; paper: MockPaper; sit: SitView; sits: Record<string, SitView>; now: number; fresh: boolean }) {
  const t = useT();
  const router = useRouter();
  const toCentre = useToCentre();
  const online = useOnline();
  const mayPlay = useMayPlay();
  const p = kp();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const answers = useMock((s) => s.sits[paper.id]?.answers.filter((a) => a !== null).length ?? null);
  const received = sit.receivedAt;
  // A receipt from before is simply there; one that comes while the student watches is flown in.
  const [flies] = useState(fresh || !received);
  const run = useRun(SEND_MS, { rest: flies ? 'start' : 'end' });
  const { play } = run;
  const [landed, setLanded] = useState(!flies);
  const [busy, setBusy] = useState(false);
  const gone = !!received && flies;

  const send = useCallback(async () => {
    setBusy(true);
    await syncSit(paper.id);
    setBusy(false);
  }, [paper.id]);
  useEffect(() => {
    if (received) return;
    const first = setTimeout(() => void send(), 0);
    const again = setInterval(() => void send(), RETRY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [online, received, send]);
  useEffect(() => {
    if (!gone) return;
    const id = setTimeout(play, 500);
    return () => clearTimeout(id);
  }, [gone, play]);
  useAfter(gone, mayPlay ? 500 + SEND_MS * LANDED : 0, () => {
    setLanded(true);
    haptic.success();
    playSound('bonus');
  });

  const down = landed && !!received;
  const until = Date.parse(paper.answersUntil);
  const out = now >= Date.parse(day.resultsAt);
  const finished = sit.finishedAt ?? now;
  const passed = Math.min(1, Math.max(0.02, ((received ?? now) - finished) / Math.max(1, until - finished)));
  const next = myPapers(day).find((x) => x.id !== paper.id && !sits[x.id] && canBook(x, now));
  const sending = !!received || busy || online;
  const title = down ? t('mock.paperIn') : sending ? t('mock.sendingT') : t('mock.finishedAt', { time: hour(finished) });
  const body = down ? (sit.late && out ? t('mock.rankNot') : t('mock.cardInBody', { date: fullDate(dateOf(day.resultsAt), language), time: hour(day.resultsAt) })) : sending ? t('mock.sendingBody', { n: answers ?? paper.questions }) : t('mock.finishedBody');

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 8 }}>
          {!down ? (
            <Btn tone="gold" label={t('mock.sendNow')} disabled={busy || !!received} onPress={() => void send()} />
          ) : (
            <PopIn>
              {out ? <Btn tone="gold" label={t('mock.seeLate')} onPress={() => router.replace({ pathname: '/mock-reveal', params: { paper: paper.id } })} /> : <Btn tone="gold" label={t('mock.toCentre')} onPress={toCentre} />}
            </PopIn>
          )}
          {next ? <Btn sm tone="lilac" label={t('mock.nextAt', { subject: subjectName(next, language), time: hour(next.startsAt) })} onPress={() => router.replace('/mock-seat')} /> : null}
        </SoftFoot>
      }
    >
      <TitleRow title={subjectName(paper, language)} icon="close" onBack={toCentre} label={t('mock.close')} />
      <View style={{ paddingHorizontal: 16 }}>
        <SendScene run={run} received={!!received} waiting={!received && !online} answers={answers ?? paper.questions} time={hour(received ?? now)} line={sit.ranked ? t('mock.rankCounts') : t('mock.rankNot')} width={width - 32} />
        <View accessibilityLiveRegion="polite" style={{ marginTop: 18, paddingHorizontal: 12, minHeight: 86 }}>
          <T size={24} lh={31} w="900" center accessibilityRole="header">
            {title}
          </T>
          <T size={16} lh={23} w="700" center color={p.sub} style={{ marginTop: 4 }}>
            {body}
          </T>
        </View>
        {sit.late ? null : (
          <SoftCard style={{ marginTop: 14, paddingVertical: 14 }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: soft().track, overflow: 'hidden' }}>
              <View style={{ width: `${passed * 100}%`, height: 10, borderRadius: 5, backgroundColor: received || passed < 0.75 ? '#22c55e' : '#FFC93C' }} />
            </View>
            <Row between gap={10} style={{ marginTop: 8 }}>
              <T size={14} lh={19} w="800" color={p.sub} style={{ flexShrink: 1 }}>
                {t('mock.finishedAt', { time: hour(finished) })}
              </T>
              <T size={14} lh={19} w="800" color={p.sub} style={{ flexShrink: 1, textAlign: 'right' }}>
                {t('mock.mustArrive', { time: hour(until) })}
              </T>
            </Row>
          </SoftCard>
        )}
      </View>
    </Screen>
  );
}
