import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Polygon, Rect } from 'react-native-svg';
import { useEffect, useMemo, useRef, useState } from 'react';

import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { rankArt } from '@/ranks';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Glow, Pulse, useCountUp } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { rewardCopy, streakCopy } from '@/data/feedback';
import { dayKey, shouldCelebrateStreak, xpAtLevel, xpToNext } from '@/lib/progress';
import { getActiveCourse } from '@/content';
import { levelTitle, resumeFor } from '@/data/home';
import { useAcademicProfile } from '@/store/academic';
import { useProgress, useUserStore, type Reward } from '@/store/user';
import { colors, shadowMd, shadowSm } from '@/theme';

const SHADOW_XL = '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';

function Confetti() {
  return (
    <Svg pointerEvents="none" width="100%" height={144} viewBox="0 0 360 140" style={{ position: 'absolute', top: 8, left: 0, right: 0, opacity: 0.85 }}>
      <Circle cx={45} cy={30} r={4} fill="#FFC93C" />
      <Rect x={78} y={22} width={6} height={6} rx={2} fill="#3D5AFE" transform="rotate(25 78 22)" />
      <Circle cx={115} cy={52} r={3.5} fill="#7C4DFF" />
      <Rect x={290} y={28} width={7} height={7} rx={2} fill="#FF4D6D" transform="rotate(40 290 28)" />
      <Circle cx={320} cy={58} r={4} fill="#FFC93C" />
      <Circle cx={270} cy={80} r={3} fill="#22C55E" />
      <Polygon points="50,75 54,83 62,84 56,90 58,98 50,93 42,98 44,90 38,84 46,83" fill="#FFC93C" opacity={0.8} />
      <Polygon points="310,95 313,101 319,102 314,106 316,112 310,109 304,112 306,106 301,102 307,101" fill="#7C4DFF" opacity={0.8} />
    </Svg>
  );
}

function LevelUpCard({ reward, name, onContinue }: { reward: Reward; name: string; onContinue: () => void }) {
  const copy = rewardCopy(reward, name);
  const toNext = xpToNext(reward.toLevel) - (reward.totalXp - xpAtLevel(reward.toLevel));
  // The XP earned counts up as the card appears.
  const earned = useCountUp(reward.xp, 900);
  return (
    <View className="items-center overflow-hidden rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: SHADOW_XL }}>
      <LinearGradient
        colors={['rgba(187,195,255,0.4)', 'rgba(239,236,255,0.2)', 'transparent']}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 140 }}
      />
      {copy.leveledUp ? <Confetti /> : null}

      <View className="mb-3 rounded-full bg-primary px-3 py-1" style={{ boxShadow: shadowSm }}>
        <Text variant="label-sm" className="uppercase tracking-wider text-on-primary">
          {copy.tag}
        </Text>
      </View>

      <View className="mt-1 items-center justify-center" style={{ width: 180, height: 170 }}>
        <Pulse style={{ position: 'absolute' }}>
          <Glow color="rgba(255,223,154,0.45)" size={150} />
        </Pulse>
        <Image
          source={copy.leveledUp ? images.celebrate : images.mascot}
          contentFit="contain"
          accessibilityLabel={copy.title}
          style={{ width: 170, height: 170 }}
        />
        {copy.leveledUp && reward ? (
          // The rank the student has reached: its emblem on the corner of the celebration.
          <Image source={rankArt(reward.toLevel)} contentFit="contain" accessibilityLabel={`${levelTitle(reward.toLevel).title} rank`} style={{ position: 'absolute', right: -6, bottom: -6, width: 78, height: 78 }} />
        ) : null}
      </View>

      <View className="mb-4 mt-1 items-center">
        <Text variant="headline-md" className="text-center">
          {copy.title}
        </Text>
        <Text variant="body-md" className="mt-1 max-w-xs text-center text-on-surface-variant">
          {copy.body}
        </Text>
      </View>

      <View className="mb-space-md w-full gap-2 rounded-xl bg-surface-container-low p-space-sm" style={{ boxShadow: shadowSm }}>
        <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-outline">
          Session summary
        </Text>
        {[
          { icon: 'bolt', bg: 'bg-secondary-fixed', color: colors.secondary, label: 'XP earned', value: `+${earned}` },
          ...(reward.answered ? [{ icon: 'check_circle', bg: 'bg-primary-fixed', color: colors.primary, label: 'Correct answers', value: `${reward.correct}/${reward.answered}` }] : []),
          { icon: 'military_tech', bg: 'bg-tertiary-fixed', color: colors.tertiary, label: `To Level ${reward.toLevel + 1}`, value: `${toNext} XP` },
        ].map((row) => (
          <View key={row.label} className="flex-row items-center justify-between rounded-lg bg-surface-container-lowest p-2" style={{ boxShadow: shadowSm }}>
            <View className="flex-row items-center gap-2">
              <View className={`h-9 w-9 items-center justify-center rounded-lg ${row.bg}`}>
                <Icon name={row.icon} size={20} color={row.color} />
              </View>
              <Text variant="label-md">{row.label}</Text>
            </View>
            <Text variant="label-md" weight="900">
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      <View className="w-full">
        <TactileButton label="Continue" tone="tertiary" radius={12} labelWeight="700" trailingIcon="arrow_forward" onPress={onContinue} />
      </View>
    </View>
  );
}

function StreakCard({ streak, extended, onContinue }: { streak: number; extended: boolean; onContinue: () => void }) {
  const copy = streakCopy(streak, extended);
  return (
    <View className="overflow-hidden rounded-xl p-space-md" style={{ boxShadow: shadowMd }}>
      <LinearGradient
        colors={[colors['surface-container-lowest'], colors['surface-container-low']]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <Glow color="rgba(255,223,154,0.4)" size={96} style={{ position: 'absolute', top: -24, right: -24 }} />

      <View className="mb-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-secondary-container" style={{ boxShadow: shadowSm }}>
            <Icon name="local_fire_department" size={24} color={colors['on-secondary-container']} />
          </View>
          <View>
            <Text variant="headline-sm">{copy.title}</Text>
            <Text variant="label-sm" weight="800" className="uppercase text-secondary">
              {copy.subtitle}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-1">
          <Text variant="stats-counter" className="text-on-secondary-fixed">
            {streak}
          </Text>
          <Icon name="whatshot" size={16} color={colors['on-secondary-fixed']} />
        </View>
      </View>

      <View className="mb-space-md gap-2 rounded-lg bg-surface-container-lowest p-3" style={{ boxShadow: shadowSm }}>
        <View className="flex-row items-start gap-3">
          <Image source={images.streak} contentFit="contain" style={{ width: 66, height: 72 }} accessibilityLabel="Ollie holding a streak flame" />
          <View className="min-w-0 flex-1">
            <Text variant="body-md">
              {streak >= 2 ? `${streak} days in a row` : 'Day one is done'} -{' '}
              <Text variant="body-md" weight="700" className="text-secondary">
                small steps every day
              </Text>{' '}
              are what get you exam-ready.
            </Text>
            <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
              {copy.detail}
            </Text>
          </View>
        </View>
        <View className="mt-1 gap-1.5">
          <View className="flex-row items-center justify-between">
            <Text variant="label-sm" className="text-outline">
              {copy.reached ? `Milestone ${copy.reached}d` : 'Start'}
            </Text>
            <Text variant="label-sm" weight="700" className="text-secondary">
              {streak} {streak === 1 ? 'Day' : 'Days'}
            </Text>
            <Text variant="label-sm" className="text-outline">
              Next: {copy.next}d
            </Text>
          </View>
          <View className="h-3 overflow-hidden rounded-full bg-surface-container-high p-0.5">
            <View className="h-full rounded-full bg-secondary-fixed-dim" style={{ width: `${Math.max(copy.pct, 8)}%` }} />
          </View>
        </View>
      </View>

      <TactileButton
        label="Keep Fire Burning"
        size="md"
        onPress={onContinue}
        radius={12}
        bgColor={colors['secondary-fixed-dim']}
        fgColor={colors['on-secondary-fixed']}
        edgeColor={colors['on-secondary-container']}
        trailingIcon="local_fire_department"
      />
    </View>
  );
}


/** After a lesson or practice session the reward screen should lead somewhere: the next lesson, one tap away. */
function UpNextCard({ title, subtitle, minutes, onStart }: { title: string; subtitle: string; minutes: number; onStart: () => void }) {
  return (
    <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm, borderWidth: 2, borderColor: colors['primary-fixed'] }}>
      <View className="flex-row items-center gap-1.5">
        <Icon name="swords" size={16} color={colors.primary} />
        <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-primary">
          Up next
        </Text>
      </View>
      <View className="gap-0.5">
        <Text variant="headline-sm" weight="800">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {minutes > 0 ? `${subtitle} · ~${minutes} mins` : subtitle}
        </Text>
      </View>
      <TactileButton label="Start next lesson" size="md" radius={12} labelWeight="800" trailingIcon="arrow_forward" onPress={onStart} />
    </View>
  );
}

export default function FeedbackScreen() {
  const router = useRouter();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const reward = useUserStore((st) => st.lastReward);
  const name = useUserStore((st) => st.name);
  const clearReward = useUserStore((st) => st.clearReward);
  const markStreakCelebrated = useUserStore((st) => st.markStreakCelebrated);
  // Read once on arrival: marking it shown below must not take the celebration back mid-screen.
  const [celebrate] = useState(() => !!reward && shouldCelebrateStreak(reward.streak, useUserStore.getState().streakCelebratedOn, dayKey()));
  const hasReward = !!reward;
  const profile = useAcademicProfile();
  const { lessonIds } = useProgress();
  // The lesson the student is up to, when this reward is going back to the learning tabs (not to the Lab or another tool).
  const next = useMemo(() => {
    if (!profile || (to && to !== '/(tabs)' && to !== '/(tabs)/learn')) return null;
    const course = getActiveCourse(profile.path, profile.subjects);
    if (!course) return null;
    const r = resumeFor(course, lessonIds);
    return r.cta === 'Continue' ? r : null;
  }, [profile, to, lessonIds]);

  const leveledUp = !!reward && reward.toLevel > reward.fromLevel;

  // A reward arrives with a success tick and a chime (a fanfare for a new level), once.
  const streakKept = !!reward && reward.streakExtended;
  useEffect(() => {
    if (!hasReward) return;
    haptic.success();
    playSound(leveledUp ? 'levelUp' : 'complete');
    // The first activity of the day keeps the streak going: its own sound follows once the chime has faded.
    // On the day of the big streak the celebration screen plays it instead.
    if (!streakKept || celebrate) return;
    const id = setTimeout(() => playSound('streak'), leveledUp ? 2200 : 1300);
    return () => clearTimeout(id);
  }, [hasReward, leveledUp, streakKept, celebrate]);

  // Reaching the 5-day streak: a full-screen celebration rises over this screen once the reward has had a moment to land.
  // Marked as shown only when it opens, so leaving at once keeps it for the next session today.
  const celebrated = useRef(false);
  useEffect(() => {
    if (!celebrate || celebrated.current) return;
    const id = setTimeout(() => {
      celebrated.current = true;
      markStreakCelebrated();
      router.push('/streak-celebration');
    }, 700);
    return () => clearTimeout(id);
  }, [celebrate, markStreakCelebrated, router]);

  // Opened without finishing anything (for example from a stale link): nothing to celebrate.
  if (!reward) return <Redirect href="/(tabs)" />;

  const done = () => {
    clearReward();
    router.replace((to ?? '/(tabs)') as never);
  };
  // Straight into the next lesson: the tabs stay underneath, so back still lands on them.
  const startNext = () => {
    if (!next) return done();
    clearReward();
    router.replace(next.href as never);
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      bottomPad={24}
      header={
        <>
          <View className="flex-row items-center gap-space-sm">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={done}
              className="h-11 w-11 items-center justify-center rounded-full"
            >
              <Icon name="close" size={24} color={colors['on-surface-variant']} />
            </Pressable>
            <Image source={images.logo} contentFit="contain" style={{ height: 30, width: 30 }} />
            <Text variant="headline-sm" className="ml-space-xs tracking-tight">
              BoshPlus
            </Text>
          </View>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
            <Icon name="person" size={18} color={colors['on-primary']} />
          </View>
        </>
      }
    >
      <View className="mt-2 gap-space-lg px-margin pt-4">
        <LevelUpCard reward={reward} name={name} onContinue={done} />
        <StreakCard streak={reward.streak} extended={reward.streakExtended} onContinue={done} />
        {next ? <UpNextCard title={next.title} subtitle={next.subtitle} minutes={next.minutesLeft} onStart={startNext} /> : null}
      </View>
    </Screen>
  );
}
