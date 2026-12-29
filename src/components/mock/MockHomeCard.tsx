import { useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useRun, type Run } from '@/components/invite/run';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { fullDate } from '@/lib/plain-date';
import { faceOf, type FaceKind } from '@/mock/face';
import { dateOf, endsAt, hour, startsAt, subjectName } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockDay } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import { CalTile, Envelope, Moon, OpenDoor, Quiet } from './MockArt';
import { untilWords } from './words';

const VIOLET = ['#7c4dff', '#5a2fd6'] as const;
const NIGHT = ['#1c2560', '#10173f'] as const;
const GREEN = ['#11803c', '#0a5c2a'] as const;
const DEEP = ['#4a2bd1', '#2f1a99'] as const;
const LOOK: Record<FaceKind, { bg: readonly [string, string]; title: StringKey; cta: StringKey }> = {
  open: { bg: VIOLET, title: 'mock.title', cta: 'mock.bookSeat' },
  booked: { bg: VIOLET, title: 'mock.title', cta: 'mock.seeSeat' },
  tomorrow: { bg: NIGHT, title: 'mock.cardTomorrow', cta: 'mock.checkPhone' },
  today: { bg: VIOLET, title: 'mock.cardToday', cta: 'mock.seeSeat' },
  doors: { bg: GREEN, title: 'mock.cardDoors', cta: 'mock.goIn' },
  now: { bg: GREEN, title: 'mock.cardDoors', cta: 'mock.goIn' },
  sitting: { bg: GREEN, title: 'mock.cardSitting', cta: 'mock.continuePaper' },
  in: { bg: DEEP, title: 'mock.cardIn', cta: 'mock.seeSeat' },
  over: { bg: DEEP, title: 'mock.cardOver', cta: 'mock.seePapers' },
  results: { bg: DEEP, title: 'mock.cardResults', cta: 'mock.openEnvelope' },
  seen: { bg: DEEP, title: 'mock.cardResults', cta: 'mock.seeResults' },
};
const STEPS: StringKey[] = ['mock.stepBook', 'mock.stepTomorrow', 'mock.stepSit', 'mock.stepResults'];

/** Mock Exam Day on the Exam Centre's home. Nothing at all until a day is open for the student's course. */
export function MockHomeCard() {
  const { day, sits, now } = useMockDay();
  const seen = useMock((s) => s.rewarded);
  return day ? <Card day={day} now={now} face={faceOf(day, now, sits, seen)} /> : null;
}

function Card({ day, now, face }: { day: MockDay; now: number; face: ReturnType<typeof faceOf> }) {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { kind, paper, step } = face;
  const look = LOOK[kind];
  const run = useRun(1100, { auto: true, delay: 150 });
  const { play } = run;
  // Each new moment turns the picture over again.
  const [shown, setShown] = useState(kind);
  useEffect(() => {
    if (shown === kind) return;
    play();
    const id = setTimeout(() => setShown(kind), 0);
    return () => clearTimeout(id);
  }, [kind, play, shown]);

  const words = { subject: paper ? subjectName(paper, language) : '', time: paper ? hour(kind === 'sitting' ? endsAt(paper) : paper.startsAt) : '' };
  const body =
    kind === 'booked' ? t('mock.cardBooked', words)
    : kind === 'tomorrow' ? t('mock.cardTomorrowBody', words)
    : kind === 'today' ? t('mock.cardTodayBody', words)
    : kind === 'doors' ? t('mock.cardDoorsBody', words)
    : kind === 'now' ? t('mock.cardNow', words)
    : kind === 'sitting' ? t('mock.cardSittingBody', words)
    : kind === 'in' ? t('mock.cardInBody', { date: fullDate(dateOf(day.resultsAt), language), time: hour(day.resultsAt) })
    : kind === 'over' ? t('mock.cardOverBody')
    : kind === 'results' ? (paper?.sat ? t('mock.cardResultsBody', { n: paper.sat, ...words }) : words.subject)
    : kind === 'seen' ? t('mock.cardSeen')
    : t('mock.cardOpen');
  const live = kind === 'doors' || kind === 'now' || kind === 'sitting';
  const chip = live ? t('mock.live') : kind === 'results' ? t('mock.new') : kind === 'in' ? untilWords(t, Date.parse(day.resultsAt), now) : kind === 'over' || kind === 'seen' ? null : untilWords(t, startsAt(paper ?? day.papers[0]), now);
  const at = (pathname: string): Href => (paper ? ({ pathname, params: { paper: paper.id } } as Href) : (pathname as Href));
  const href: Href =
    kind === 'open' || kind === 'over' ? '/mock-day'
    : kind === 'tomorrow' ? '/mock-check'
    : kind === 'doors' || kind === 'now' ? at('/mock-wait')
    : kind === 'sitting' ? at('/mock-paper')
    : kind === 'results' ? at('/mock-reveal')
    : kind === 'seen' ? at('/mock-result')
    : '/mock-seat';
  const art: ReactNode = kind === 'tomorrow' ? <Moon /> : live ? <OpenDoor /> : kind === 'results' || kind === 'seen' || kind === 'in' ? <Envelope open={kind === 'seen'} /> : <CalTile day={day.day} language={language} />;

  const tile = useAnimatedStyle(() => {
    const v = run.t.value;
    const turn = kf(v, 1100, [[0, -95], [40, 14], [62, 0]], EASE.out);
    return { opacity: v < 20 ? 0 : 1, transform: turn === 0 ? [] : [{ perspective: 400 }, { rotateY: `${turn}deg` }, { scale: kf(v, 1100, [[0, 0.8], [40, 1]]) }] };
  });
  const say = useAnimatedStyle(() => ({ opacity: kf(run.t.value, 1100, [[10, 0], [50, 1]]), transform: [{ translateX: kf(run.t.value, 1100, [[10, 26], [55, 0]], EASE.soft) }] }));

  return (
    <View style={{ gap: 14 }}>
      <View style={{ padding: 16, borderRadius: 24, backgroundColor: look.bg[0], marginBottom: 5, boxShadow: `0 5px 0 0 ${look.bg[1]}` }}>
        <Row gap={14} style={{ minHeight: 98 }}>
          <Animated.View style={[{ width: 96, alignItems: 'center' }, tile]}>
            <Quiet>{art}</Quiet>
          </Animated.View>
          <Animated.View style={[{ flex: 1, minWidth: 0 }, say]}>
            <T size={22} lh={28} w="900" color="#ffffff" accessibilityRole="header">
              {t(look.title)}
            </T>
            <T size={15} lh={21} w="700" color="#ffffff" style={{ marginTop: 4 }}>
              {body}
            </T>
          </Animated.View>
        </Row>
        {chip ? (
          <Row gap={6} style={{ alignSelf: 'flex-start', marginTop: 10, height: 30, paddingHorizontal: 11, borderRadius: 999, backgroundColor: '#ffffff' }}>
            {live ? <LiveDot /> : kind === 'results' ? null : <ArtIcon name="ui-clock" size={19} />}
            <T size={13} lh={18} w="900" color="#191930">
              {chip}
            </T>
          </Row>
        ) : null}
        <Btn tone="gold" label={t(look.cta)} trailingIcon="arrow_forward" onPress={() => router.push(href)} style={{ marginTop: 12 }} />
      </View>
      <Track step={step} run={run} />
    </View>
  );
}

/** Book, get ready, sit it, results: the student walks along it. */
function Track({ step, run }: { step: number; run: Run }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const me = useUserStore((x) => x.avatar);
  const [width, setWidth] = useState(0);
  const gap = width ? (width - 80) / 3 : 0;
  const to = step * gap;
  const from = Math.max(0, step - 1) * gap;
  const fill = useAnimatedStyle(() => ({ width: kf(run.t.value, 1100, [[30, from], [90, to]], EASE.inOut) }));
  const walk = useAnimatedStyle(() => {
    const v = run.t.value;
    const hop = from === to ? 0 : kf(v, 1100, [[30, 0], [45, -13], [60, 0], [76, -9], [90, 0]], EASE.inOut);
    return { transform: [{ translateX: kf(v, 1100, [[30, from], [90, to]], EASE.inOut) }, { translateY: hop }, { rotate: `${from === to ? 0 : kf(v, 1100, [[30, 0], [45, -7], [60, 0], [76, 6], [90, 0]])}deg` }] };
  });
  return (
    <SoftCard style={{ paddingHorizontal: 0, paddingTop: 16, paddingBottom: 12 }}>
      <View accessible accessibilityLabel={`${t('mock.title')}: ${t(STEPS[step])}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 62 }}>
        <View style={{ position: 'absolute', left: 40, right: 40, top: 17, height: 6, borderRadius: 3, backgroundColor: s.track }} />
        <Animated.View style={[{ position: 'absolute', left: 40, top: 17, height: 6, borderRadius: 3, backgroundColor: '#7c4dff' }, fill]} />
        {STEPS.map((k, i) => (
          <View key={k} style={{ position: 'absolute', left: i * gap, width: 80, alignItems: 'center', opacity: width ? 1 : 0 }}>
            <View style={{ marginTop: 12, width: 16, height: 16, borderRadius: 8, backgroundColor: i <= step ? '#7c4dff' : '#cfc6f5' }} />
            <T size={13} lh={18} w={i === step ? '900' : '700'} color={i === step ? p.text : p.sub} numberOfLines={1} style={{ marginTop: 14 }}>
              {t(k)}
            </T>
          </View>
        ))}
        <Animated.View style={[{ position: 'absolute', left: 20, top: 0, opacity: width ? 1 : 0 }, walk]}>
          <View style={{ borderRadius: 22, borderWidth: 3, borderColor: '#7c4dff' }}>
            <StudentAvatar id={me} size={34} />
          </View>
        </Animated.View>
      </View>
    </SoftCard>
  );
}

/** A red light that breathes: it is happening now. */
export function LiveDot({ color = '#e11d48' }: { color?: string }) {
  const calm = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (calm) return;
    o.set(withRepeat(withTiming(0.25, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(o);
  }, [calm, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }, style]} />;
}
