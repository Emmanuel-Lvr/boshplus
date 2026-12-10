import { useRouter } from 'expo-router';
import { useEffect, useRef, type RefObject } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';

import { images } from '@/assets';
import { K, kp, LinkBtn, T } from '@/components/kit';
import { Moves } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { LaterNote, SetupFrame } from '@/components/setup/SetupFrame';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { daysUntilExam, examMonthsFor, nextJourneyRoute, pacingFor, type ExamHorizon } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useDraftPath, useOnboardingStore } from '@/store/onboarding';
import { isDark } from '@/theme';

const DIGIT = 32;
/** Two turns of 0 to 9, so each digit spins through a full turn before it stops, like a slot machine. */
const REEL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function Chip({ label, on, disabled, onPress }: { label: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  const fx = useSetupFx();
  const p = kp();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={onPress} style={{ flexGrow: 1, flexBasis: '22%', opacity: disabled ? 0.35 : 1 }}>
      <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={on ? (fx?.beat ?? 0) : 0}>
        <View style={{ height: 46, borderRadius: 14, borderWidth: 2, borderColor: on ? K.violet : p.line, backgroundColor: on ? K.violet : p.card, boxShadow: `0 3px 0 0 ${on ? K.violetEdge : p.line}`, alignItems: 'center', justifyContent: 'center' }}>
          <T k="b" size={15} lh={20} w="900" color={on ? '#ffffff' : p.text} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {label}
          </T>
        </View>
      </Moves>
    </Pressable>
  );
}

/** The days left, each digit spinning in like a slot machine and stopping one after the other. */
function Days({ days }: { days: number }) {
  const fx = useSetupFx();
  const beat = fx?.beat ?? 0;
  const digits = String(Math.max(days, 0)).split('').map(Number);
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {digits.map((d, i) => (
        <View key={`${digits.length}-${i}`} style={{ height: DIGIT, width: 20, overflow: 'hidden', borderRadius: 6, backgroundColor: kp().card, boxShadow: `inset 0 -2px 0 0 ${isDark() ? '#40271a' : '#ffd6bb'}` }}>
          <Moves frames={{ y: [0, -(10 + d) * DIGIT] }} duration={1150} delay={150 + i * 140} trigger={beat}>
            {REEL.map((n, k) => (
              <T key={k} allowFontScaling={false} size={24} lh={DIGIT} w="900" center>
                {String(n)}
              </T>
            ))}
          </Moves>
        </View>
      ))}
    </View>
  );
}

/** The paper calendar: the chosen month and year, with three pages tearing off each time the target changes. */
function Calendar({ month, year, tile }: { month: string; year: string; tile: RefObject<ViewInstance | null> }) {
  const fx = useSetupFx();
  const beat = fx?.beat ?? 0;
  const page = (extra: object) => ({ position: 'absolute' as const, left: 0, top: 0, right: 0, bottom: 0, borderRadius: 10, backgroundColor: '#ffffff', overflow: 'hidden' as const, ...extra });
  return (
    <View ref={tile} collapsable={false} style={{ width: 52, height: 58 }}>
      <View style={page({ boxShadow: '0 4px 10px rgba(20,20,43,0.12)' })}>
        <View style={{ height: 17, backgroundColor: '#e5484d', alignItems: 'center', justifyContent: 'center' }}>
          <T allowFontScaling={false} size={10} lh={13} w="900" color="#ffffff">
            {year}
          </T>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <T allowFontScaling={false} size={15} lh={19} w="900" color="#191930">
            {month}
          </T>
        </View>
      </View>
      {[2, 1, 0].map((i) => (
        <Moves key={i} frames={{ rotateX: [0, -115], y: [0, 10], opacity: [1, 0] }} perspective={300} origin="top" duration={450} delay={i * 90} ease="in" trigger={beat} style={page({ boxShadow: '0 2px 4px rgba(20,20,43,0.10)' })}>
          <View style={{ height: 17, backgroundColor: '#e5484d' }} />
        </Moves>
      ))}
      <View style={{ position: 'absolute', left: 12, top: -4, width: 6, height: 10, borderRadius: 3, backgroundColor: '#3d3a5c' }} />
      <View style={{ position: 'absolute', right: 12, top: -4, width: 6, height: 10, borderRadius: 3, backgroundColor: '#3d3a5c' }} />
    </View>
  );
}

/** The week under the count: each day lights up in turn once the target is set. */
function Week() {
  const t = useT();
  const fx = useSetupFx();
  const beat = fx?.beat ?? 0;
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
      {t('setup.target.week')
        .split(',')
        .map((l, i) => (
          <View key={i} style={{ alignItems: 'center', gap: 2 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: p.track }}>
              <Moves frames={{ scale: [0, 1.5, 1], opacity: [0, 1, 1] }} duration={400} delay={1050 + i * 80} trigger={beat} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: K.violet }} />
            </View>
            <T allowFontScaling={false} size={9} lh={11} w="900" color={p.mute}>
              {l}
            </T>
          </View>
        ))}
    </View>
  );
}

function TargetBody() {
  const router = useRouter();
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const tile = useRef<ViewInstance>(null);
  const draftPath = useDraftPath();
  const examMonths = examMonthsFor(draftPath);
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const horizon = useOnboardingStore((s) => s.examHorizon);
  const month = useOnboardingStore((s) => s.examMonth);
  const storedYear = useOnboardingStore((s) => s.examYear);
  const setExam = useOnboardingStore((s) => s.setExam);

  const now = new Date();
  const thisYear = now.getFullYear();
  // Only years with a session still ahead can be picked.
  const years = [thisYear, thisYear + 1, thisYear + 2].filter((y) => examMonths.some((m) => daysUntilExam(y, m, now) > 0));

  // Sensible default the first time: this year's June session while it is still ahead, otherwise next year's.
  const juneOpen = daysUntilExam(thisYear, 5, now) > 0;
  useEffect(() => {
    if (horizon === null) setExam({ horizon: juneOpen ? 'this-year' : 'next-year', month: 5, year: juneOpen ? thisYear : thisYear + 1 });
  }, [horizon, setExam, thisYear, juneOpen]);

  const undecided = horizon === 'undecided';
  const year = storedYear ?? thisYear + 1;
  const monthOpen = (m: number) => daysUntilExam(year, m, now) > 0;
  const days = daysUntilExam(year, month, now);
  const horizonOf = (y: number): ExamHorizon => (y === thisYear ? 'this-year' : 'next-year');
  const pacing = pacingFor(days);
  const short = t('setup.monthsShort').split(',');
  const long = t('setup.months').split(',');

  const landed = () => {
    const s = useOnboardingStore.getState();
    const first = !s.earnedSteps.includes('target');
    s.earn('target');
    fx?.fly({ from: tile, to: 'date', look: { source: ICON_ART['exam-countdown'], size: 48 }, earned: first, emote: ['event_available', '#e5484d'] });
  };
  const pickMonth = (m: number) => {
    setExam({ horizon: horizonOf(year), month: m, year });
    landed();
  };
  const pickYear = (y: number) => {
    const m = daysUntilExam(y, month, now) > 0 ? month : (examMonths.find((x) => daysUntilExam(y, x, now) > 0) ?? month);
    setExam({ horizon: horizonOf(y), month: m, year: y });
    landed();
  };
  const notSure = () => {
    useOnboardingStore.getState().earn('target');
    setExam({ horizon: 'undecided' });
    router.push(nextJourneyRoute('target', { family, level, status }) as never);
  };

  return (
    <>
      <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550} style={{ gap: 8 }}>
        <T k="tag" size={12} lh={16} w="900" color={p.sub}>
          {t('setup.target.month')}
        </T>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('setup.target.month')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {examMonths.map((m) => (
            <Chip key={m} label={examMonths.length > 4 ? (short[m] ?? '') : (long[m] ?? '')} on={!undecided && m === month} disabled={!monthOpen(m)} onPress={() => pickMonth(m)} />
          ))}
        </View>
        <T k="tag" size={12} lh={16} w="900" color={p.sub} style={{ marginTop: 2 }}>
          {t('setup.target.year')}
        </T>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('setup.target.year')} style={{ flexDirection: 'row', gap: 8 }}>
          {years.map((y) => (
            <Chip key={y} label={String(y)} on={!undecided && y === year} onPress={() => pickYear(y)} />
          ))}
        </View>
      </Moves>

      <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={700}>
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: undecided ? p.halo : p.orangeBg }}>
          <Calendar month={undecided ? '?' : (short[month] ?? '').toUpperCase()} year={undecided ? t('setup.target.yearShort') : String(year)} tile={tile} />
          {undecided ? (
            <T k="sm" w="700" color={p.sub} style={{ flex: 1 }}>
              {t('setup.target.undecided')}
            </T>
          ) : (
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View accessible accessibilityLabel={t('setup.target.daysLeft', { n: Math.max(days, 0) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Days days={days} />
                <T k="b" size={15} lh={20} w="900">
                  {t(days === 1 ? 'setup.target.dayToGo' : 'setup.target.daysToGo')}
                </T>
              </View>
              <T k="sm" w="700" color={p.sub}>
                {t('setup.target.pace', { n: pacing.perDay })}
              </T>
              <Week />
            </View>
          )}
        </View>
      </Moves>
      <LinkBtn center label={t('setup.target.notSure')} color={p.sub} onPress={notSure} />
      <LaterNote>{t('setup.later')}</LaterNote>
    </>
  );
}

/** Setup: when the exam is. Pages tear off the calendar, the days left spin in, and Ollie paces the plan to it. */
export default function ExamTargetScreen() {
  const router = useRouter();
  const t = useT();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const horizon = useOnboardingStore((s) => s.examHorizon);
  const year = useOnboardingStore((s) => s.examYear);
  const month = useOnboardingStore((s) => s.examMonth);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('target'));
  const set = horizon === 'undecided' || (horizon !== null && year !== null && daysUntilExam(year, month) > 0);

  return (
    <SetupFrame
      step="target"
      pose={images.exam}
      eyebrow={t('setup.target.eyebrow')}
      xp={!paid}
      title={[t('setup.target.t1'), t('setup.target.t2')]}
      active="date"
      cta={{
        label: t('setup.continue'),
        offLabel: t('setup.target.off'),
        on: set,
        onPress: () => {
          useOnboardingStore.getState().earn('target');
          router.push(nextJourneyRoute('target', { family, level, status }) as never);
        },
      }}
    >
      <TargetBody />
    </SetupFrame>
  );
}
