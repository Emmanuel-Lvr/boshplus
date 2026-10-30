import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { daysUntilExam, examMonthsFor, MONTH_NAMES, nextJourneyRoute, pacingFor, SETUP_STEP_XP, type ExamHorizon } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

const HORIZONS: { id: ExamHorizon; label: string }[] = [
  { id: 'this-year', label: 'This year' },
  { id: 'next-year', label: 'Next year' },
  { id: 'undecided', label: 'Not sure yet' },
];

const RING_R = 66;
const RING_C = 2 * Math.PI * RING_R;

function CountdownRing({ days }: { days: number }) {
  // The arc shows how much of a year is left, capped at a full circle.
  const frac = Math.max(0.04, Math.min(1, days / 365));
  return (
    <View className="my-1 h-44 w-44 items-center justify-center">
      <Svg width="100%" height="100%" viewBox="0 0 160 160">
        <Circle cx={80} cy={80} r={RING_R} fill="transparent" stroke={colors['surface-container']} strokeWidth={12} />
        <Circle
          cx={80}
          cy={80}
          r={RING_R}
          fill="transparent"
          stroke={colors['primary-container']}
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - frac)}
          rotation={-90}
          origin="80, 80"
        />
      </Svg>
      <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
        <Text variant="display-hero" className="text-primary" style={{ lineHeight: 46 }}>
          {days.toLocaleString('en-US')}
        </Text>
        {/* Inside a fixed ring: it may grow a little with the font setting, never past the ring. */}
        <Text variant="label-sm" weight="800" maxFontSizeMultiplier={1.1} className="mt-1 uppercase text-outline" style={{ letterSpacing: 1.5 }}>
          {days === 1 ? 'Day to go' : 'Days to go'}
        </Text>
      </View>
      <View className="absolute right-6 top-2 h-7 w-7 items-center justify-center rounded-full bg-secondary-container" style={{ boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <Icon name="stars" size={16} color={colors['on-secondary-container']} />
      </View>
    </View>
  );
}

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

  return (
    <OnboardingScreen
      step="target"
      canContinue={undecided || days > 0}
      onContinue={() => {
        earn('target');
        router.push(nextJourneyRoute('target', { family, level, status }) as never);
      }}
    >
      <View className="gap-space-md">
        <View className="gap-space-xs">
          <View className="flex-row items-center gap-1.5 self-start rounded-full bg-primary-fixed px-2.5 py-0.5">
            <Icon name="flag" size={14} color={colors['on-primary-fixed']} />
            <Text variant="label-sm" className="text-on-primary-fixed">
              EXAM TARGET
            </Text>
          </View>
          <Text variant="headline-md" className="tracking-tight">
            When&apos;s the big day?
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            Set a target so BoshPlus can build your personalized roadmap.
          </Text>
        </View>

        <View accessibilityRole="radiogroup" className="flex-row gap-space-xs rounded-2xl bg-surface-container p-1">
          {HORIZONS.map((h) => {
            const active = h.id === 'undecided' ? undecided : !undecided && year === (h.id === 'this-year' ? thisYear : thisYear + 1);
            const disabled = h.id === 'this-year' && !thisYearOpen;
            return (
              <Pressable
                key={h.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: active, disabled }}
                disabled={disabled}
                onPress={() => pickHorizon(h.id)}
                className={`flex-1 items-center rounded-xl px-1 py-2 ${active ? 'bg-surface-container-lowest' : ''}`}
                style={{ opacity: disabled ? 0.4 : 1, boxShadow: active ? `0 3px 0 0 ${colors['primary-fixed']}` : undefined }}
              >
                {/* Three equal segments in one row: a little growth with the font setting, and one line. */}
                <Text variant="label-md" weight={active ? '800' : '700'} numberOfLines={1} maxFontSizeMultiplier={1.15} className={active ? 'text-primary' : 'text-on-surface-variant'}>
                  {h.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {undecided ? (
          <View className="items-center gap-2 rounded-[24px] bg-surface-container-lowest p-5" style={{ boxShadow: `0 6px 0 0 ${colors['surface-container']}` }}>
            <Icon name="event" size={36} color={colors.primary} />
            <Text variant="headline-sm">No problem!</Text>
            <Text variant="body-md" className="text-center text-on-surface-variant">
              We&apos;ll plan a steady, flexible pace for now. Set your exam date any time in your profile and Ollie will tighten the plan.
            </Text>
          </View>
        ) : (
          <>
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between px-1">
                <Text variant="label-sm" className="uppercase tracking-wider text-outline">
                  Target Session
                </Text>
                <View className="flex-row items-center gap-0.5">
                  <Icon name="edit_calendar" size={14} color={colors.primary} />
                  <Text variant="label-sm" className="text-primary">
                    {draftPath ? pathInfo(draftPath).board : ''}
                  </Text>
                </View>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2, paddingBottom: 7 }}>
                {examMonths.map((m) => {
                  const active = m === month;
                  const open = monthOpen(m);
                  return (
                    <Pressable
                      key={m}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active, disabled: !open }}
                      disabled={!open}
                      onPress={() => pickMonth(m)}
                      className={`flex-row items-center gap-1.5 rounded-xl py-1.5 ${active ? 'bg-primary px-4' : 'bg-surface-container-low px-3.5'}`}
                      style={{ opacity: open ? (active ? 1 : 0.8) : 0.35, boxShadow: active ? `0 3px 0 0 ${colors.primary}` : undefined }}
                    >
                      {active ? <Icon name="check_circle" size={16} color={colors['on-primary']} /> : null}
                      <Text variant={active ? 'label-lg' : 'label-md'} className={active ? 'text-on-primary' : 'text-on-surface-variant'}>
                        {MONTH_NAMES[m]}
                      </Text>
                    </Pressable>
                  );
                })}
                <View className="h-1 w-1 rounded-full bg-outline-variant" />
                {years.map((y) => {
                  const active = y === year;
                  return (
                    <Pressable
                      key={y}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      onPress={() => pickYear(y)}
                      className={`flex-row items-center gap-1 rounded-xl py-1.5 ${active ? 'bg-surface-container-highest px-4' : 'bg-surface-container-low px-3'}`}
                      style={{ opacity: active ? 1 : 0.8, boxShadow: active ? `0 3px 0 0 ${colors['outline-variant']}` : undefined }}
                    >
                      {active ? <Icon name="event" size={16} color={colors.primary} /> : null}
                      <Text variant={active ? 'label-lg' : 'label-md'} className={active ? 'text-on-surface' : 'text-on-surface-variant'}>
                        {y}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View className="items-center gap-4 overflow-hidden rounded-[24px] bg-surface-container-lowest p-5" style={{ boxShadow: `0 6px 0 0 ${colors['surface-container']}` }}>
              <View className="w-full flex-row items-center justify-between">
                <View className="flex-row items-center gap-1.5 rounded-lg bg-surface-container-high px-2.5 py-1">
                  <Icon name="school" size={15} color={colors.primary} />
                  <Text variant="label-sm" weight="800" className="uppercase text-primary">
                    {track}
                  </Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Icon name="calendar_month" size={16} color={colors.outline} />
                  <Text variant="label-md" weight="800" className="uppercase tracking-wide">
                    {MONTH_NAMES[month]} {year}
                  </Text>
                </View>
              </View>

              <CountdownRing days={Math.max(days, 0)} />

              <View className="w-full flex-row items-start gap-3 rounded-2xl bg-surface-container-low p-3.5">
                <View className="h-9 w-9 items-center justify-center rounded-xl bg-tertiary-container" style={{ boxShadow: `0 2px 0 0 ${colors.tertiary}` }}>
                  <Icon name="smart_toy" size={20} color={colors['on-tertiary-container']} />
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="label-sm" weight="900" className="text-tertiary">
                      OLLIE&apos;S PACING TIP
                    </Text>
                  </View>
                  <Text variant="body-sm" className="text-on-surface-variant" style={{ lineHeight: 18 }}>
                    {pacing.text}{' '}
                    <Text variant="body-sm" weight="800" className="text-on-surface">
                      {pacing.perDay} questions/day
                    </Text>{' '}
                    keeps you on track for exam day.
                  </Text>
                </View>
              </View>

              <Pulse>
                <View className="flex-row items-center gap-2 rounded-full bg-secondary-fixed px-3 py-1.5" style={{ boxShadow: `0 2px 0 0 ${colors['secondary-fixed-dim']}` }}>
                  <Icon name="verified" size={18} color={colors.secondary} />
                  <Text variant="label-md" className="text-on-secondary-fixed">
                    +{SETUP_STEP_XP} XP Target Locked
                  </Text>
                </View>
              </Pulse>
            </View>

            <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low px-3 py-2">
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="800" numberOfLines={1}>
                  Your Track
                </Text>
                <Text variant="body-sm" className="text-outline">
                  {track} · {trackSub}
                </Text>
              </View>
              <View className="rounded-md bg-surface-container px-2 py-0.5">
                <Text variant="label-sm" weight="800" className="text-primary">
                  {pacing.label}
                </Text>
              </View>
            </View>
          </>
        )}

        <View className="flex-row items-center justify-center gap-1.5 px-4">
          <Icon name="info" size={16} color={colors.outline} />
          <Text variant="body-sm" className="text-outline">
            You can adjust your exam target anytime in your Profile.
          </Text>
        </View>
      </View>
    </OnboardingScreen>
  );
}
