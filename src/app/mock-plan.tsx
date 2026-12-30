import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useRun, type Run } from '@/components/invite/run';
import { Choice, SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { MockEmpty } from '@/components/mock/MockGate';
import { ResultGate } from '@/components/mock/ResultGate';
import { SORT_MS, SortScene } from '@/components/mock/SortScene';
import { EASE, kf, useAfter, useMayPlay } from '@/components/moments/kit';
import { PopIn, SwapIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { boxesOf, pilesOf, weeklyFor, weekNow, weeksOf, type PlanWeek } from '@/mock/after-plan';
import { useMock } from '@/mock/store';
import type { MockResult } from '@/mock/types';
import { useStudyLog } from '@/store/studyLog';

const MINUTES = [10, 15, 25];

/** The wrong answers sorted into topics, and four weeks made from them. Adding it raises the weekly goal when it is too low. */
export default function MockPlanScreen() {
  return <ResultGate>{(result) => <Plan key={result.paper} result={result} />}</ResultGate>;
}

function Plan({ result }: { result: MockResult }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const { width } = useWindowDimensions();
  const mayPlay = useMayPlay();
  const saved = useMock((st) => st.plans[result.paper]);
  const goal = useStudyLog((st) => st.weeklyGoal);
  const [minutes, setMinutes] = useState(saved?.minutes ?? 15);
  const [raised, setRaised] = useState(false);
  const [round, setRound] = useState(0);
  const [sorted, setSorted] = useState(false);
  const run = useRun(SORT_MS, { auto: true });
  const wrong = result.wrong.length;
  const piles = pilesOf(result);
  const weeks = weeksOf(piles);
  const now = saved ? weekNow(saved.from, dayKey()) : 0;
  useAfter(!sorted, mayPlay ? SORT_MS * 0.82 : 0, () => setSorted(true));
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/mock-result', params: { paper: result.paper } }));

  if (piles.length === 0) return <MockEmpty outcome="unavailable" onRetry={back} title={t('mock.fullMarks')} body="" />;

  const practise = (topic: string): Href => ({ pathname: '/practice-topic', params: { subject: result.subjectId, topic } });
  const hrefOf = (w: PlanWeek): Href => (w.kind === 'topic' ? practise(w.topic) : w.kind === 'fix' ? '/mistakes' : { pathname: '/exam-create', params: { subject: result.subjectId, count: String(result.max) } });
  const wordsOf = (w: PlanWeek): [string, string] => (w.kind === 'topic' ? [w.topic, t('mock.weekTopic')] : w.kind === 'fix' ? [t('mock.weekFix'), t('mock.weekFixSub')] : [t('mock.weekPaper'), t('mock.weekPaperSub', { n: result.max })]);
  const add = () => {
    const want = weeklyFor(minutes);
    setRaised(want > goal);
    // A goal the student already set higher is never lowered.
    if (want > goal) useStudyLog.getState().setWeeklyGoal(want);
    useMock.getState().setPlan(result.paper, saved?.from ?? dayKey(), minutes);
    haptic.success();
  };
  const added = saved?.minutes === minutes;
  const first = weeks[now];
  const again = () => {
    setSorted(false);
    setRound((n) => n + 1);
    run.play();
  };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 8 }}>
          {added ? (
            <PopIn>
              <Btn tone="gold" label={first.kind === 'topic' ? t('mock.startWith', { topic: first.topic }) : wordsOf(first)[0]} trailingIcon="arrow_forward" onPress={() => router.push(hrefOf(first))} />
            </PopIn>
          ) : (
            <Btn tone="gold" label={t('mock.addPlan')} onPress={add} />
          )}
          <Row gap={10}>
            <Btn sm flex tone="lilac" label={wrong === 1 ? t('mock.seeMistakes1') : t('mock.seeMistakes', { n: wrong })} onPress={() => router.push('/mistakes')} />
            <Btn sm flex tone="lilac" label={t('mock.sortAgain')} onPress={again} />
          </Row>
        </SoftFoot>
      }
    >
      <TitleRow title={t('mock.planTitle')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <SortScene boxes={boxesOf(piles)} run={run} width={width - 32} title={sorted ? (piles.length === 1 ? t('mock.planSorted1') : t('mock.planSorted', { n: piles.length })) : t('mock.planWrong', { n: wrong })} />
        <SoftCard style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
          <Weeks key={round} run={run} rows={weeks.map((w, i) => ({ when: i === now ? t('mock.thisWeek') : t('mock.weekN', { n: i + 1 }), title: wordsOf(w)[0], sub: wordsOf(w)[1], past: i < now, now: i === now, go: () => router.push(hrefOf(w)) }))} />
        </SoftCard>
        <Row gap={10}>
          <T size={15} lh={20} w="800" style={{ flex: 1, paddingLeft: 4 }}>
            {t('mock.minutesDay')}
          </T>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('mock.minutesDay')} style={{ flexDirection: 'row', gap: 8 }}>
            {MINUTES.map((n) => (
              <Choice key={n} label={String(n)} on={minutes === n} height={44} size={16} onPress={() => setMinutes(n)} style={{ width: 62 }} />
            ))}
          </View>
        </Row>
        {added ? (
          <SwapIn key={`${goal}`}>
            <T size={14} lh={20} w="700" color={p.sub} accessibilityLiveRegion="polite" style={{ paddingHorizontal: 4 }}>
              {raised ? t('mock.planAdded', { n: goal }) : t('mock.planKept', { n: goal })}
            </T>
          </SwapIn>
        ) : null}
      </View>
    </Screen>
  );
}

interface WeekRow {
  when: string;
  title: string;
  sub: string;
  past: boolean;
  now: boolean;
  go: () => void;
}
const ROW = 68;

function Weeks({ rows, run }: { rows: WeekRow[]; run: Run }) {
  const s = soft();
  const line = useAnimatedStyle(() => ({ transform: [{ scaleY: kf(run.t.value, SORT_MS, [[70, 0], [98, 1]], EASE.cubic) }] }));
  return (
    <View>
      <View style={{ position: 'absolute', left: 14, top: ROW / 2, bottom: ROW / 2, width: 6, borderRadius: 3, backgroundColor: s.track }} />
      <Animated.View style={[{ position: 'absolute', left: 14, top: ROW / 2, bottom: ROW / 2, width: 6, borderRadius: 3, backgroundColor: '#a68bff', transformOrigin: '50% 0%' }, line]} />
      {rows.map((r, i) => (
        <Week key={i} i={i} run={run} row={r} />
      ))}
    </View>
  );
}

function Week({ i, run, row }: { i: number; run: Run; row: WeekRow }) {
  const p = kp();
  const s = soft();
  const at = 68 + i * 5;
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, SORT_MS, [[at, 0], [at + 8, 1]]), transform: [{ translateX: kf(run.t.value, SORT_MS, [[at, 50], [at + 15, 0]], EASE.soft) }] }));
  return (
    <Animated.View style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.when}. ${row.title}. ${row.sub}`}
        onPress={() => {
          haptic.tap();
          row.go();
        }}
      >
        {({ pressed }) => (
          <Row gap={14} style={{ minHeight: ROW, paddingVertical: 5, opacity: pressed ? 0.6 : 1 }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 4, alignItems: 'center', justifyContent: 'center', borderColor: row.now ? '#7c4dff' : row.past ? '#a68bff' : s.lip, backgroundColor: p.card }}>
              <T size={14} lh={18} w="900" color={row.now ? s.ink : p.sub} maxFontSizeMultiplier={1}>
                {i + 1}
              </T>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14} lh={18} w="800" color={s.ink}>
                {row.when}
              </T>
              <T size={17} lh={22} w="900" numberOfLines={2}>
                {row.title}
              </T>
              <T size={14} lh={18} w="600" color={p.sub}>
                {row.sub}
              </T>
            </View>
            <Ms name="chevron_right" size={24} color={s.ink} />
          </Row>
        )}
      </Pressable>
    </Animated.View>
  );
}
