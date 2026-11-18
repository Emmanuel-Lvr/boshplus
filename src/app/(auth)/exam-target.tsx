import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Bob, Chip, Col, K, KCard, KPill, Ms, Ring, Row, Sect, T, kp } from '@/components/kit';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { pathInfo } from '@/academic';
import { daysUntilExam, examMonthsFor, MONTH_NAMES, nextJourneyRoute, pacingFor, SETUP_STEP_XP, type ExamHorizon } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore } from '@/store/onboarding';

const HORIZONS: { id: ExamHorizon; label: string }[] = [
  { id: 'this-year', label: 'This year' },
  { id: 'next-year', label: 'Next year' },
  { id: 'undecided', label: 'Not sure yet' },
];

export default function ExamTargetScreen() {
  const router = useRouter();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const draftPath = useDraftPath();
  const examMonths = examMonthsFor(draftPath);
  const status = useOnboardingStore((s) => s.status);
  const horizon = useOnboardingStore((s) => s.examHorizon);
  const month = useOnboardingStore((s) => s.examMonth);
  const storedYear = useOnboardingStore((s) => s.examYear);
  const setExam = useOnboardingStore((s) => s.setExam);
  const earn = useOnboardingStore((s) => s.earn);

  const now = new Date();
  const thisYear = now.getFullYear();
  // "This year" only makes sense while one of the exam months is still ahead.
  const thisYearOpen = examMonths.some((m) => daysUntilExam(thisYear, m, now) > 0);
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

  const pickHorizon = (id: ExamHorizon) => {
    Haptics.selectionAsync();
    earn('target');
    if (id === 'undecided') return setExam({ horizon: id });
    const y = id === 'this-year' ? thisYear : thisYear + 1;
    // Keep the chosen month if it is still ahead, otherwise fall back to the first one that is.
    const m = daysUntilExam(y, month, now) > 0 ? month : examMonths.find((x) => daysUntilExam(y, x, now) > 0) ?? month;
    setExam({ horizon: id, month: m, year: y });
  };
  const pickMonth = (m: number) => {
    Haptics.selectionAsync();
    earn('target');
    setExam({ horizon: horizonOf(year), month: m, year });
  };
  const pickYear = (y: number) => {
    Haptics.selectionAsync();
    earn('target');
    const m = daysUntilExam(y, month, now) > 0 ? month : examMonths.find((x) => daysUntilExam(y, x, now) > 0) ?? month;
    setExam({ horizon: horizonOf(y), month: m, year: y });
  };

  const pacing = pacingFor(days);
  const track = draftPath ? pathInfo(draftPath).short : '';
  const trackSub = status === 'retaking' ? 'Retaking' : 'Preparing';

  const p = kp();
  const PACE = {
    'Sprint mode': { icon: 'directions_run', art: require('../../../assets/images/ui/pace-sprint.webp') as number, fill: 'orange' as const, bg: p.orangeBg },
    'Steady pace': { icon: 'trending_up', art: require('../../../assets/images/ui/pace-steady.webp') as number, fill: 'blue' as const, bg: p.tint },
    'Comfortable pace': { icon: 'hiking', art: require('../../../assets/images/ui/pace-comfortable.webp') as number, fill: 'mint' as const, bg: p.mintBg },
  }[pacing.label] ?? { icon: 'hiking', art: require('../../../assets/images/ui/pace-comfortable.webp') as number, fill: 'mint' as const, bg: p.mintBg };
  const ringColour = days <= 60 ? K.orange : days <= 180 ? K.blue : K.mint;
  const horizonActive = (id: ExamHorizon) => (id === 'undecided' ? undecided : !undecided && year === (id === 'this-year' ? thisYear : thisYear + 1));

  return (
    <OnboardingScreen
      step="target"
      canContinue={undecided || days > 0}
      onContinue={() => {
        earn('target');
        router.push(nextJourneyRoute('target', { family, level, status }) as never);
      }}
    >
      <Col gap={14}>
        <Col gap={6}>
          <T k="tag" color={p.primary}>
            Exam target
          </T>
          <T k="h1" accessibilityRole="header">
            When is your exam?
          </T>
          <T k="b" color={p.sub}>
            Set a target so BoshPlus can build your personalized roadmap.
          </T>
        </Col>

        <Col gap={8}>
          <Sect title="Target Session" k="lbl" right={<KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} />} />
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: p.track }}>
            {HORIZONS.map((h) => {
              const active = horizonActive(h.id);
              const disabled = h.id === 'this-year' && !thisYearOpen;
              return (
                <Pressable
                  key={h.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active, disabled }}
                  disabled={disabled}
                  onPress={() => pickHorizon(h.id)}
                  style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? p.card : 'transparent', boxShadow: active ? `0 2px 0 0 ${p.line}` : undefined, opacity: disabled ? 0.4 : 1 }}
                >
                  <T k="lbl" size={13} color={active ? p.text : p.sub} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                    {h.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Col>

        {undecided ? (
          <KCard flat bg={p.violetBg} borderColor="transparent" style={{ alignItems: 'center', gap: 10 }}>
            <Bob>
              <Image source={images.thinking} contentFit="contain" style={{ width: 120, height: 120 }} accessibilityIgnoresInvertColors />
            </Bob>
            <T k="h3" center>
              No problem!
            </T>
            <T k="b" center color={p.sub}>
              We’ll plan a steady, flexible pace for now. Set your exam date any time in your profile and Ollie will tighten the plan.
            </T>
            <KPill tone="blue" label={`${track} · ${trackSub}`} />
          </KCard>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="radiogroup" accessibilityLabel="Exam month and year">
              {examMonths.map((m) => (
                <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: m === month, disabled: !monthOpen(m) }} disabled={!monthOpen(m)} onPress={() => pickMonth(m)} style={{ opacity: monthOpen(m) ? 1 : 0.35 }}>
                  <View pointerEvents="none">
                    <Chip label={MONTH_NAMES[m]} on={m === month} />
                  </View>
                </Pressable>
              ))}
              {years.map((y) => (
                <Pressable key={y} accessibilityRole="radio" accessibilityState={{ checked: y === year }} onPress={() => pickYear(y)}>
                  <View pointerEvents="none">
                    <Chip label={String(y)} icon="event" iconFill={false} on={y === year} />
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <KCard>
              <Row gap={16} accessibilityLiveRegion="polite">
                <Ring value={Math.round(Math.max(0.04, Math.min(1, days / 365)) * 100)} color={ringColour} accessibilityLabel={`${Math.max(days, 0)} days to go`}>
                  <T allowFontScaling={false} w="900" size={days > 999 ? 30 : 38} lh={42}>
                    {Math.max(days, 0).toLocaleString('en-US')}
                  </T>
                  <T k="tag" color={p.sub}>
                    {days === 1 ? 'Day to go' : 'Days to go'}
                  </T>
                </Ring>
                <Col gap={8} f1 style={{ alignItems: 'flex-start' }}>
                  <KPill tone="blue" label={`${track} · ${trackSub}`} />
                  <T k="b" w="800">
                    {MONTH_NAMES[month]} {year}
                  </T>
                  <T k="sm" color={p.sub}>
                    {pacing.perDay} questions a day keeps you on track.
                  </T>
                </Col>
              </Row>
            </KCard>

            <KCard tight flat bg={PACE.bg} borderColor="transparent">
              <Row gap={12} top>
                <Image source={PACE.art} contentFit="contain" style={{ width: 48, height: 48 }} accessible={false} accessibilityIgnoresInvertColors />
                <Col gap={2} f1>
                  <T k="b" w="900">
                    {pacing.label}
                  </T>
                  <T k="sm" color={p.sub}>
                    {pacing.text.replace(/\s*Doing$/, '')}
                  </T>
                </Col>
              </Row>
            </KCard>
          </>
        )}

        <Row gap={6} center>
          <Ms name="tune" size={18} color={p.mute} />
          <T k="sm" color={p.sub}>
            You can adjust your exam target anytime in your Profile.
          </T>
        </Row>
      </Col>
    </OnboardingScreen>
  );
}
