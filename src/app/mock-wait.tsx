import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { useRun } from '@/components/invite/run';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { DOORS_MS, HallDoors, LastSeconds } from '@/components/mock/HallDoors';
import { AgainClock, Quiet, ShutDoor } from '@/components/mock/MockArt';
import { MockEmpty, useToCentre } from '@/components/mock/MockGate';
import { LiveDot } from '@/components/mock/MockHomeCard';
import { clockWords } from '@/components/mock/words';
import { PopIn } from '@/components/ui/motion';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { mockApi } from '@/mock/api';
import { useMe } from '@/mock/me';
import { canBook, doorsCloseAt, endsAt, hour, myPapers, phaseOf, startsAt, subjectName, WAITING_MS, type SitView } from '@/mock/rules';
import { openPaper, type OpenOutcome } from '@/mock/sync';
import type { MockDay, MockPaper } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

const GEAR: StringKey[] = ['mock.gearCalc', 'mock.gearPaper', 'mock.gearWater'];
/** How often a student in the room says so, and how often a phone without signal tries the door again. */
const PING_MS = 30_000;
const RETRY_MS = 4_000;

/** The door of one paper: the waiting room, a door that has shut, or the same paper on another day. */
export default function MockWaitScreen() {
  const { day, sits, now, outcome, refresh } = useMockDay(250);
  const { paper: id } = useLocalSearchParams<{ paper?: string }>();
  if (!day) return <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
  const paper = day.papers.find((p) => p.id === id);
  if (!paper) return <Redirect href="/mock-day" />;
  return <Door key={paper.id} day={day} paper={paper} sits={sits} now={now} />;
}

function Door({ day, paper, sits, now }: { day: MockDay; paper: MockPaper; sits: Record<string, SitView>; now: number }) {
  const phase = phaseOf(paper, now, sits[paper.id]);
  // A paper that opens while the student stands here lets the doors swing first; one that was open already goes straight in.
  const [arrived] = useState(phase);
  if (phase === 'missed') return <Late paper={paper} />;
  if (phase === 'closed') return <Closed day={day} paper={paper} sits={sits} now={now} />;
  if (arrived === 'sitting' || arrived === 'missed') return <Redirect href={{ pathname: '/mock-paper', params: { paper: paper.id } }} />;
  if (phase === 'done') return <Redirect href={{ pathname: '/mock-handed', params: { paper: paper.id } }} />;
  if (!day.seat?.papers.includes(paper.id)) return <Redirect href="/mock-day" />;
  return <Hall paper={paper} now={now} />;
}

function Hall({ paper, now }: { paper: MockPaper; now: number }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const me = useMe();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const doors = useRun(DOORS_MS, { rest: 'start' });
  const [gear, setGear] = useState([false, false, false]);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [state, setState] = useState<'shut' | OpenOutcome>('shut');
  const busy = useRef(false);

  const left = startsAt(paper) - now;
  const started = left <= 0;
  const opened = state === 'opened';

  // Says "here" while waiting, and learns how many others are.
  useEffect(() => {
    if (started) return;
    let live = true;
    const ping = () =>
      mockApi.wait(paper.id).then(
        (n) => live && setWaiting(n),
        () => live && setWaiting(-1),
      );
    void ping();
    const timer = setInterval(() => void ping(), PING_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [paper.id, started]);

  const { play } = doors;
  const enter = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const outcome = await openPaper(paper.id, false);
    busy.current = false;
    setState(outcome);
    if (outcome === 'opened') {
      haptic.success();
      playSound('bonus');
      play();
    }
  }, [paper.id, play]);

  // The hour: a moment apart from phone to phone, so they do not all knock in the same instant. Without signal it knocks again.
  useEffect(() => {
    if (!started || opened) return;
    const first = setTimeout(() => void enter(), Math.random() * 1200);
    const again = setInterval(() => void enter(), RETRY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [enter, opened, started]);

  const seconds = Math.ceil(left / 1000);
  const trouble = !opened && state !== 'shut' && state !== 'early';
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/mock-seat'));

  return (
    <Screen
      tabBar={false}
      bottomPad={16}
      {...softPage()}
      footer={
        <SoftFoot>
          {opened ? (
            <PopIn delay={900}>
              <Btn tone="gold" label={t('mock.toDesk')} trailingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/mock-paper', params: { paper: paper.id } })} />
            </PopIn>
          ) : (
            <View style={{ minHeight: 56, borderRadius: 16, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: soft().track }}>
              <T size={16} lh={21} w="900" color={p.sub} center>
                {started ? t('mock.openingPaper') : t('mock.opensItself', { time: hour(paper.startsAt) })}
              </T>
            </View>
          )}
        </SoftFoot>
      }
    >
      <TitleRow title={subjectName(paper, language)} icon="close" onBack={leave} label={t('mock.leaveRoom')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <View>
          <HallDoors width={width - 32} title={started ? t('mock.doorsAre') : t('mock.opensIn')} clock={started ? hour(paper.startsAt) : clockWords(left)} part={1 - left / WAITING_MS} run={doors} avatar={me.avatar} open={opened} />
          {!started && seconds <= 3 ? <LastSeconds key={seconds} n={seconds} /> : null}
        </View>
        {trouble ? (
          <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14, backgroundColor: isDark() ? p.goldBg : '#fff1c9' }}>
            <T size={15} lh={21} w="800" color={isDark() ? p.goldInk : '#5c4300'} accessibilityLiveRegion="polite">
              {state === 'offline' ? t('mock.openOffline') : state === 'doors_closed' ? t('mock.closedT') : t('mock.failed')}
            </T>
          </SoftCard>
        ) : waiting === null || started ? null : (
          <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
            <Row gap={10}>
              <LiveDot color={waiting < 0 ? '#FFC93C' : '#22c55e'} />
              <T size={16} lh={21} w="900" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                {waiting < 0 ? t('mock.waitingOff') : waiting <= 1 ? t('mock.waiting1') : t('mock.waitingN', { n: waiting })}
              </T>
            </Row>
          </SoftCard>
        )}
        <Row gap={8} style={{ alignItems: 'stretch' }}>
          {GEAR.map((k, i) => {
            const on = gear[i];
            return (
              <Pressable
                key={k}
                accessibilityRole="checkbox"
                accessibilityLabel={t(k)}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  haptic.select();
                  setGear((g) => g.map((x, j) => (j === i ? !x : x)));
                }}
                style={{ flex: 1 }}
              >
                {({ pressed }) => (
                  <View style={{ minHeight: 64, paddingHorizontal: 4, borderRadius: 16, borderWidth: 3, alignItems: 'center', justifyContent: 'center', borderColor: on ? '#11803c' : soft().lip, backgroundColor: on ? (isDark() ? p.mintBg : '#dcf7e6') : p.card, transform: [{ translateY: pressed ? 3 : 0 }] }}>
                    <T size={14} lh={18} w="900" center numberOfLines={1} adjustsFontSizeToFit>
                      {t(k)}
                    </T>
                    <T size={14} lh={18} w="800" center color={on ? (isDark() ? p.mintInk : '#0a5c2a') : p.sub}>
                      {on ? t('mock.gearReady') : t('mock.gearAsk')}
                    </T>
                  </View>
                )}
              </Pressable>
            );
          })}
        </Row>
        <T size={14} lh={19} w="700" center color={p.sub}>
          {t('mock.doorsLine', { a: hour(doorsCloseAt(paper)), b: hour(endsAt(paper)) })}
        </T>
      </View>
    </Screen>
  );
}

/** After the doors shut: what is still open today, or when this paper can be sat without a rank. */
function Closed({ day, paper, sits, now }: { day: MockDay; paper: MockPaper; sits: Record<string, SitView>; now: number }) {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const next = myPapers(day).find((x) => x.id !== paper.id && !sits[x.id] && canBook(x, now));
  return (
    <Case title={subjectName(paper, language)} art={<ShutDoor size={112} />} head={t('mock.closedT')} body={next ? t('mock.closedNext', { subject: subjectName(next, language), time: hour(next.startsAt) }) : t('mock.closedNone', { time: hour(endsAt(paper)) })}>
      <Btn tone="gold" label={t('mock.seeSeat')} onPress={() => router.replace('/mock-seat')} />
    </Case>
  );
}

/** The day has gone: the same paper, with a timer of its own. */
function Late({ paper }: { paper: MockPaper }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<OpenOutcome | null>(null);
  const subject = subjectName(paper, language);
  const start = async () => {
    setBusy(true);
    setFailed(null);
    const outcome = await openPaper(paper.id, true);
    if (outcome === 'opened') return router.replace({ pathname: '/mock-paper', params: { paper: paper.id } });
    setBusy(false);
    setFailed(outcome);
  };
  return (
    <Case title={subject} art={<AgainClock size={112} />} head={t('mock.lateTitle', { subject })} body={t('mock.lateBody', { m: paper.minutes })}>
      {failed ? (
        <T size={14} lh={20} w="700" center color={p.roseInk} accessibilityLiveRegion="polite">
          {failed === 'offline' ? t('mock.openOffline') : t('mock.failed')}
        </T>
      ) : null}
      <Btn tone="gold" label={busy ? t('mock.openingPaper') : t('mock.lateStart')} disabled={busy} onPress={() => void start()} />
    </Case>
  );
}

function Case({ title, art, head, body, children }: { title: string; art: ReactNode; head: string; body: string; children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const toCentre = useToCentre();
  return (
    <Screen tabBar={false} bottomPad={24} {...softPage()} footer={<SoftFoot style={{ gap: 8 }}>{children}</SoftFoot>}>
      <TitleRow title={title} onBack={() => (router.canGoBack() ? router.back() : toCentre())} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16 }}>
        <SoftCard big style={{ alignItems: 'center', gap: 10, paddingVertical: 26 }}>
          <PopIn>
            <Quiet>{art}</Quiet>
          </PopIn>
          <T size={22} lh={28} w="900" center accessibilityRole="header">
            {head}
          </T>
          <T size={16} lh={23} w="700" center color={kp().sub}>
            {body}
          </T>
        </SoftCard>
      </View>
    </Screen>
  );
}
