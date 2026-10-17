import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { images } from '@/assets';
import { labRankArt } from '@/studytools/game/rank-art';
import { Icon } from '@/components/ui/Icon';
import { DropIn, PopIn, PressScale, Pulse } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { dayKey, liveStreak } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { useUserStore } from '@/store/user';
import {
  CHEST_XP,
  dayFor,
  discoveries,
  MAX_TRIAL_XP,
  questCount,
  questsFinished,
  questsFor,
  rankFor,
  TRIAL_LENGTH,
  trialStars,
  type Celebration,
  type QuestDef,
} from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { colors, game } from '@/theme';

/** Everything the Lab screens need about today, worked out from the saved state. */
export function useLab() {
  const store = useLabStore();
  const state = labStateOf(store);
  const today = dayKey();
  const day = dayFor(state, today);
  const quests = questsFor(today);
  return { state, today, day, quests, rank: rankFor(discoveries(state)), allDone: questsFinished(day, quests) === quests.length };
}

/** The streak the student has on the Home screen (a trial counts towards it, a calculation does not). */
export function useStreak(): number {
  return useUserStore((s) => liveStreak(s.streak, s.lastActive, dayKey(), s.frozenDays));
}

/* ------------------------------------------------------------------ toasts */

const TOAST_TONE: Record<Celebration['kind'], { bg: string; fg: string }> = {
  discovery: { bg: colors['primary-fixed'], fg: colors.primary },
  quest: { bg: 'rgba(34,197,94,0.18)', fg: game['mint-edge'] },
  'chest-ready': { bg: 'rgba(255,201,60,0.3)', fg: game['yellow-edge'] },
  chest: { bg: 'rgba(255,201,60,0.3)', fg: game['yellow-edge'] },
  badge: { bg: colors['tertiary-fixed'], fg: colors.tertiary },
  rank: { bg: colors['tertiary-fixed'], fg: colors.tertiary },
  level: { bg: 'rgba(255,143,31,0.2)', fg: game['orange-edge'] },
};

/**
 * Shows what the Lab just noticed (a new element, a finished quest, a badge) as a small card that drops in at the top of
 * whichever tool is open, one at a time. Mounted once in the Study Tools layout.
 */
export function LabToastHost() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const current = useLabStore((s) => s.celebrations[0]);
  const dismiss = useLabStore((s) => s.dismissCelebration);
  const id = current?.id;
  const kind = current?.kind;

  useEffect(() => {
    if (!id || !kind) return;
    if (kind === 'discovery') haptic.tap();
    else haptic.success();
    if (kind === 'quest') playSound('correct');
    else if (kind === 'badge' || kind === 'chest' || kind === 'chest-ready') playSound('complete');
    else if (kind === 'rank' || kind === 'level') playSound('levelUp');
    const timer = setTimeout(dismiss, kind === 'discovery' ? 2200 : 3200);
    return () => clearTimeout(timer);
  }, [id, kind, dismiss]);

  if (!current) return null;
  const tone = TOAST_TONE[current.kind];
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 12, right: 12, zIndex: 50 }}>
      <DropIn key={current.id}>
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={`${current.title}. ${current.detail}`}
          onPress={() => {
            dismiss();
            if (current.kind === 'chest-ready') router.push('/study-tools/lab');
          }}
          className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-2.5 pr-4"
          style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}, 0 10px 24px rgba(20,20,43,0.16)`, borderWidth: 1, borderColor: colors['outline-variant'] }}
        >
          <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: tone.bg }}>
            <Icon name={current.icon} size={26} color={tone.fg} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="label-md" weight="900" numberOfLines={2}>
              {current.title}
            </Text>
            <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
              {current.detail}
            </Text>
          </View>
        </Pressable>
      </DropIn>
    </View>
  );
}

/* ------------------------------------------------------------------ pieces */

/**
 * Stars out of three, drawn filled: the app's icon font only has an outlined star, which makes an earned star hard to tell from an
 * empty one. An earned star is gold, an empty one is the quiet line colour.
 */
export function Stars({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <View className="flex-row gap-0.5" accessible accessibilityLabel={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Svg key={n} width={size} height={size} viewBox="0 0 24 24">
          <Polygon
            points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
            fill={n <= count ? game.yellow : colors['surface-container-high']}
            stroke={n <= count ? game['yellow-edge'] : colors['outline-variant']}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </Svg>
      ))}
    </View>
  );
}

function StreakChip({ streak }: { streak: number }) {
  const lit = streak > 0;
  return (
    <View
      accessible
      accessibilityLabel={lit ? `${streak} day streak` : 'No streak yet. Finish a Daily Trial to start one.'}
      className="items-center rounded-2xl px-2.5 py-1.5"
      style={{ backgroundColor: lit ? 'rgba(255,143,31,0.16)' : colors['surface-container'] }}
    >
      <Icon name="local_fire_department" size={22} color={lit ? game['orange-edge'] : colors.outline} />
      <Text variant="label-md" weight="900" style={{ color: lit ? game['orange-edge'] : colors['on-surface-variant'] }}>
        {streak}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ hero */

/** The top of the toolbox: the student's rank, their streak, and the Daily Trial. */
export function LabHero() {
  const router = useRouter();
  const { day, rank } = useLab();
  const streak = useStreak();
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const done = day.trialDone;

  return (
    <View className="overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
      <View style={{ height: 5, backgroundColor: game.yellow }} />
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`Your lab rank: ${rank.rank.name}. ${rank.next ? `${toNext} more discoveries to ${rank.next.name}.` : 'The top rank.'} Open your progress.`}
        onPress={() => {
          haptic.tap();
          router.push('/study-tools/lab');
        }}
        scaleTo={0.985}
      >
        <View className="flex-row items-center gap-space-sm p-space-md pb-space-sm">
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel="Ollie" />
          <View className="min-w-0 flex-1 gap-1">
            <View className="flex-row items-center gap-1.5">
              {labRankArt(rank.rank.name) ? (
                <Image source={labRankArt(rank.rank.name)} contentFit="contain" style={{ width: 30, height: 30, marginVertical: -3 }} accessibilityIgnoresInvertColors />
              ) : (
                <Icon name={rank.rank.icon} size={18} color={colors.tertiary} />
              )}
              <Text variant="headline-sm" weight="900" numberOfLines={1} style={{ fontSize: 17, lineHeight: 22 }}>
                {rank.rank.name}
              </Text>
            </View>
            <ProgressBar value={rank.pct} height={10} gradient={['#FFC93C', '#FF8F1F', '#FF4D6D']} />
            <Text variant="label-sm" weight="700" numberOfLines={1} className="text-on-surface-variant">
              {rank.next ? `${toNext} more ${toNext === 1 ? 'discovery' : 'discoveries'} to ${rank.next.name}` : 'Top rank reached'}
            </Text>
          </View>
          <StreakChip streak={streak} />
        </View>
      </PressScale>

      <View style={{ height: 1, backgroundColor: colors['outline-variant'], opacity: 0.7 }} />

      <View className="flex-row items-center gap-space-sm p-space-md pt-space-sm">
        <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: done ? 'rgba(34,197,94,0.16)' : 'rgba(255,201,60,0.28)' }}>
          <Icon name={done ? 'check_circle' : 'quiz'} size={28} color={done ? game['mint-edge'] : game['yellow-edge']} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="900" numberOfLines={1}>
            {done ? 'Daily Trial cleared' : 'Daily Trial'}
          </Text>
          {done ? (
            <View className="flex-row items-center gap-1.5">
              <Stars count={trialStars(day.trialScore)} size={16} />
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                {day.trialScore}/{TRIAL_LENGTH} · new one tomorrow
              </Text>
            </View>
          ) : (
            <Text variant="label-sm" weight="700" numberOfLines={2} className="text-on-surface-variant">
              {TRIAL_LENGTH} quick questions · up to +{MAX_TRIAL_XP} XP
            </Text>
          )}
        </View>
        <TactileButton
          label={done ? 'Practice' : 'Play'}
          size="sm"
          fullWidth={false}
          tone={done ? 'soft' : 'reward'}
          leadingIcon={done ? 'replay' : 'bolt'}
          onPress={() => router.push('/study-tools/trial')}
        />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ quests */

/** One daily quest as a tile: a done one is ticked in green, an open one shows how far along it is. */
function QuestTile({ quest, count, onOpen }: { quest: QuestDef; count: number; onOpen: () => void }) {
  const done = count >= quest.target;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}, ${count} of ${quest.target}${done ? ', done' : ''}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      scaleTo={0.94}
      containerStyle={{ flex: 1 }}
      style={{ flex: 1 }}
    >
      <View className="flex-1 items-center gap-1.5 rounded-2xl px-1.5 py-2.5" style={{ backgroundColor: done ? 'rgba(34,197,94,0.12)' : colors['surface-container'], minHeight: 104 }}>
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: done ? game.mint : colors['surface-container-lowest'] }}>
          <Icon name={done ? 'check' : quest.icon} size={22} color={done ? '#ffffff' : colors.primary} />
        </View>
        <Text variant="label-sm" weight="800" numberOfLines={2} className="text-center" style={{ fontSize: 11.5, lineHeight: 14 }}>
          {quest.short}
        </Text>
        <Text variant="label-sm" weight="900" style={{ color: done ? game['mint-edge'] : colors['on-surface-variant'], fontSize: 11 }}>
          {count}/{quest.target}
        </Text>
      </View>
    </PressScale>
  );
}

/** The chest's round icon; it breathes while it is waiting to be opened. */
function ChestIcon({ ready, opened }: { ready: boolean; opened: boolean }) {
  const circle = (
    <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: ready ? game.yellow : opened ? game.mint : colors['surface-container-lowest'] }}>
      <Icon name={opened ? 'check' : ready ? 'redeem' : 'lock'} size={22} color={ready || opened ? game.ink : colors.outline} />
    </View>
  );
  return ready ? <Pulse>{circle}</Pulse> : circle;
}

/** The day's three quests and the chest they unlock. */
export function QuestStrip() {
  const router = useRouter();
  const { day, quests, allDone } = useLab();
  const openChest = useLabStore((s) => s.openChest);
  const finished = questsFinished(day, quests);
  const opened = day.chestOpened;

  return (
    <View className="gap-space-xs">
      <View className="flex-row items-center justify-between">
        <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
          Today&apos;s quests · {finished}/{quests.length}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="See all your progress" onPress={() => router.push('/study-tools/lab')} hitSlop={8}>
          <Text variant="label-md" weight="800" className="text-primary">
            Progress
          </Text>
        </Pressable>
      </View>
      <View className="flex-row gap-2">
        {quests.map((q) => (
          <QuestTile key={q.id} quest={q} count={questCount(day, q)} onOpen={() => router.push(q.href)} />
        ))}
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={opened ? `Chest opened, plus ${CHEST_XP} XP` : allDone ? `Open your chest for ${CHEST_XP} XP` : `Chest: finish all ${quests.length} quests to open it`}
          onPress={() => {
            if (allDone && !opened) openChest();
            else router.push('/study-tools/lab');
          }}
          scaleTo={0.94}
          containerStyle={{ flex: 1 }}
          style={{ flex: 1 }}
        >
          <View
            className="flex-1 items-center gap-1.5 rounded-2xl px-1.5 py-2.5"
            style={{ backgroundColor: allDone && !opened ? 'rgba(255,201,60,0.3)' : opened ? 'rgba(34,197,94,0.12)' : colors['surface-container'], minHeight: 104, boxShadow: allDone && !opened ? `0 2px 0 0 ${game['yellow-edge']}` : undefined }}
          >
            <ChestIcon ready={allDone && !opened} opened={opened} />
            <Text variant="label-sm" weight="800" className="text-center" style={{ fontSize: 11.5, lineHeight: 14 }}>
              {opened ? 'Opened' : allDone ? 'Open it!' : 'Chest'}
            </Text>
            <Text variant="label-sm" weight="900" style={{ color: allDone && !opened ? game['yellow-edge'] : colors['on-surface-variant'], fontSize: 11 }}>
              +{CHEST_XP} XP
            </Text>
          </View>
        </PressScale>
      </View>
    </View>
  );
}

/** Shown on a tool the first time something in it is found: a small pop that says it is new. */
export function NewBadge({ label = 'New!' }: { label?: string }) {
  return (
    <PopIn>
      <View className="flex-row items-center gap-1 self-start rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,201,60,0.3)' }}>
        <Icon name="bolt" size={14} color={game['yellow-edge']} />
        <Text variant="label-sm" weight="900" style={{ color: game.ink }}>
          {label}
        </Text>
      </View>
    </PopIn>
  );
}
