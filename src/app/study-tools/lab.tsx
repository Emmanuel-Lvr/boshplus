import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { labRankArt } from '@/studytools/game/rank-art';
import { Stars, useLab, useStreak } from '@/components/studytools/lab';
import { ToolScreen } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Pulse, Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import {
  badgeProgress,
  BADGES,
  BADGE_XP,
  CHEST_XP,
  collections,
  DISCOVERY_TOTAL,
  questCount,
  questsFinished,
  RANKS,
  trialStars,
  TRIAL_LENGTH,
  type BadgeDef,
  type Collection,
  type QuestDef,
} from '@/studytools/game/lab';
import { useLabStore } from '@/studytools/game/store';
import { colors, game } from '@/theme';

const card = { boxShadow: `0 3px 0 0 ${colors['outline-variant']}` } as const;

function SectionTitle({ children, right }: { children: string; right?: string }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text variant="label-md" weight="800" accessibilityRole="header" className="uppercase tracking-wider text-on-surface-variant">
        {children}
      </Text>
      {right ? (
        <Text variant="label-md" weight="800" className="text-on-surface-variant">
          {right}
        </Text>
      ) : null}
    </View>
  );
}

function QuestRow({ quest, count, onOpen }: { quest: QuestDef; count: number; onOpen: () => void }) {
  const done = count >= quest.target;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}, ${count} of ${quest.target}${done ? ', done' : ''}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      scaleTo={0.98}
    >
      <View className="flex-row items-center gap-space-sm rounded-2xl p-space-sm" style={{ backgroundColor: done ? 'rgba(34,197,94,0.12)' : colors['surface-container'] }}>
        <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: done ? game.mint : colors['surface-container-lowest'] }}>
          <Icon name={done ? 'check' : quest.icon} size={24} color={done ? '#ffffff' : colors.primary} />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="label-md" weight="800" numberOfLines={1}>
            {quest.title}
          </Text>
          <ProgressBar value={(count / quest.target) * 100} height={8} color={done ? game.mint : colors['primary-container']} trackColor={colors['surface-container-lowest']} />
        </View>
        <Text variant="label-md" weight="900" style={{ color: done ? game['mint-edge'] : colors['on-surface-variant'] }}>
          {count}/{quest.target}
        </Text>
      </View>
    </PressScale>
  );
}

function CollectionRow({ item, onOpen }: { item: Collection; onOpen: () => void }) {
  const full = item.have >= item.total;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}: ${item.have} of ${item.total}${full ? ', complete' : ''}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      className="flex-row items-center gap-space-sm py-1.5"
    >
      <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: full ? 'rgba(34,197,94,0.16)' : colors['primary-fixed'] }}>
        <Icon name={full ? 'check_circle' : item.icon} size={22} color={full ? game['mint-edge'] : colors.primary} />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row items-center justify-between">
          <Text variant="label-md" weight="800">
            {item.title}
          </Text>
          <Text variant="label-md" weight="900" className="text-on-surface-variant">
            {item.have}/{item.total}
          </Text>
        </View>
        <ProgressBar value={(item.have / item.total) * 100} height={8} color={full ? game.mint : colors['primary-container']} />
      </View>
    </Pressable>
  );
}

function BadgeTile({ badge, have, unlocked }: { badge: BadgeDef; have: number; unlocked: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={unlocked ? `${badge.title}, unlocked. ${badge.hint}.` : `${badge.title}, locked. ${badge.hint}. ${have} of ${badge.need}.`}
      className="flex-1 items-center gap-1 rounded-2xl px-1.5 py-2.5"
      style={{ backgroundColor: unlocked ? 'rgba(255,201,60,0.22)' : colors['surface-container'], opacity: unlocked ? 1 : 0.85 }}
    >
      <View className="h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: unlocked ? game.yellow : colors['surface-container-high'] }}>
        <Icon name={unlocked ? badge.icon : 'lock'} size={26} color={unlocked ? game.ink : colors.outline} />
      </View>
      <Text variant="label-sm" weight="900" numberOfLines={2} className="text-center" style={{ fontSize: 11.5, lineHeight: 14 }}>
        {badge.title}
      </Text>
      <Text variant="label-sm" weight="700" numberOfLines={2} className="text-center text-on-surface-variant" style={{ fontSize: 10.5, lineHeight: 13 }}>
        {unlocked ? 'Unlocked' : `${have}/${badge.need} · ${badge.hint}`}
      </Text>
    </View>
  );
}

/** The student's whole Lab: rank, today's quests and chest, collections, badges and a few honest numbers. */
export default function LabScreen() {
  const router = useRouter();
  const { state, day, quests, rank, allDone } = useLab();
  const streak = useStreak();
  const openChest = useLabStore((s) => s.openChest);
  const opened = day.chestOpened;
  const finished = questsFinished(day, quests);
  const unlocked = BADGES.filter((b) => state.badges[b.id] !== undefined).length;
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;

  return (
    <ToolScreen title="Your Lab" subtitle="Rank, quests and badges" fallback="/study-tools">
      <View className="gap-space-lg px-gutter">
        <Reveal index={0}>
          <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={card}>
            <View className="flex-row items-center gap-space-sm">
              <Image source={images.mascot} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Ollie" />
              <View className="min-w-0 flex-1 gap-1">
                <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                  Lab rank {rank.index + 1} of {RANKS.length}
                </Text>
                <View className="flex-row items-center gap-1.5">
                  {labRankArt(rank.rank.name) ? (
                    <Image source={labRankArt(rank.rank.name)} contentFit="contain" style={{ width: 48, height: 48, marginVertical: -6 }} accessibilityIgnoresInvertColors />
                  ) : (
                    <Icon name={rank.rank.icon} size={22} color={colors.tertiary} />
                  )}
                  <Text variant="headline-md" weight="900" numberOfLines={1} className="shrink">
                    {rank.rank.name}
                  </Text>
                </View>
                <ProgressBar value={rank.pct} height={12} gradient={['#FFC93C', '#FF8F1F', '#FF4D6D']} gloss />
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  {rank.next ? `${toNext} more ${toNext === 1 ? 'discovery' : 'discoveries'} to ${rank.next.name}` : 'You reached the top rank. Professor!'}
                </Text>
              </View>
            </View>
            <View className="flex-row gap-2">
              <View className="flex-1 items-center rounded-xl bg-surface-container py-2">
                <Text variant="stats-counter" weight="900">
                  {rank.have}/{DISCOVERY_TOTAL}
                </Text>
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  Discoveries
                </Text>
              </View>
              <View className="flex-1 items-center rounded-xl py-2" style={{ backgroundColor: streak > 0 ? 'rgba(255,143,31,0.16)' : colors['surface-container'] }}>
                <View className="flex-row items-center gap-1">
                  <Icon name="local_fire_department" size={20} color={streak > 0 ? game['orange-edge'] : colors.outline} />
                  <Text variant="stats-counter" weight="900">
                    {streak}
                  </Text>
                </View>
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  Day streak
                </Text>
              </View>
              <View className="flex-1 items-center rounded-xl bg-surface-container py-2">
                <Text variant="stats-counter" weight="900">
                  {unlocked}/{BADGES.length}
                </Text>
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  Badges
                </Text>
              </View>
            </View>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View className="gap-space-sm">
            <SectionTitle right={`${finished}/${quests.length} done`}>Today&apos;s quests</SectionTitle>
            <View className="gap-2">
              {quests.map((q) => (
                <QuestRow key={q.id} quest={q} count={questCount(day, q)} onOpen={() => router.push(q.href)} />
              ))}
            </View>
            <View
              className="flex-row items-center gap-space-sm rounded-2xl p-space-sm"
              style={{ backgroundColor: allDone && !opened ? 'rgba(255,201,60,0.3)' : opened ? 'rgba(34,197,94,0.12)' : colors['surface-container'] }}
            >
              {allDone && !opened ? (
                // The chest is ready: Ollie beside it, in place of the plain badge.
                <Image source={images.chest} contentFit="contain" style={{ width: 56, height: 52 }} accessibilityLabel="Ollie beside an open treasure chest" />
              ) : (
                <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: opened ? game.mint : colors['surface-container-lowest'] }}>
                  <Icon name={opened ? 'check' : 'lock'} size={24} color={opened ? game.ink : colors.outline} />
                </View>
              )}
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="900">
                  {opened ? 'Chest opened' : allDone ? 'Your chest is ready!' : 'Quest chest'}
                </Text>
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  {opened ? `You got +${CHEST_XP} XP today. New quests tomorrow.` : allDone ? `Open it for +${CHEST_XP} XP` : `Finish all ${quests.length} quests to open it · +${CHEST_XP} XP`}
                </Text>
              </View>
              {allDone && !opened ? (
                <Pulse>
                  <TactileButton label="Open" size="sm" fullWidth={false} tone="reward" onPress={() => openChest()} />
                </Pulse>
              ) : null}
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <View className="gap-space-xs">
            <SectionTitle>Daily Trial</SectionTitle>
            <View className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm" style={card}>
              <View className="min-w-0 flex-1 gap-1">
                <Text variant="label-md" weight="900">
                  {day.trialDone ? 'Cleared today' : 'Not played yet today'}
                </Text>
                {day.trialDone ? (
                  <View className="flex-row items-center gap-1.5">
                    <Stars count={trialStars(day.trialScore)} size={16} />
                    <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                      {day.trialScore}/{TRIAL_LENGTH} today
                    </Text>
                  </View>
                ) : (
                  <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                    The first one each day pays XP and keeps your streak going.
                  </Text>
                )}
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  Best ever: {state.bestTrial}/{TRIAL_LENGTH} · {state.totals.trial} played · {state.perfectTrials} flawless
                </Text>
              </View>
              <TactileButton label={day.trialDone ? 'Practice' : 'Play'} size="sm" fullWidth={false} tone={day.trialDone ? 'soft' : 'reward'} onPress={() => router.push('/study-tools/trial')} />
            </View>
          </View>
        </Reveal>

        <Reveal index={3}>
          <View className="gap-space-xs">
            <SectionTitle>Collections</SectionTitle>
            <View className="rounded-2xl bg-surface-container-lowest px-space-md py-space-xs" style={card}>
              {collections(state).map((c) => (
                <CollectionRow key={c.id} item={c} onOpen={() => router.push(c.href)} />
              ))}
            </View>
          </View>
        </Reveal>

        <Reveal index={4}>
          <View className="gap-space-xs">
            <SectionTitle right={`${unlocked}/${BADGES.length}`}>Badges</SectionTitle>
            {/* Rows of three, so a short last row stays on the left instead of spreading out. */}
            <View className="gap-2">
              {Array.from({ length: Math.ceil(BADGES.length / 3) }, (_, row) => BADGES.slice(row * 3, row * 3 + 3)).map((rowBadges) => (
                <View key={rowBadges[0].id} className="flex-row gap-2">
                  {rowBadges.map((b) => (
                    <BadgeTile key={b.id} badge={b} have={badgeProgress(state, b)} unlocked={state.badges[b.id] !== undefined} />
                  ))}
                  {Array.from({ length: 3 - rowBadges.length }, (_, i) => (
                    <View key={`pad${i}`} className="flex-1" />
                  ))}
                </View>
              ))}
            </View>
            <Text variant="label-sm" className="mt-1 text-on-surface-variant">
              Each badge gives +{BADGE_XP} XP, once. Your first Daily Trial of the day and the quest chest give XP too. Nothing else does, so there is nothing to farm.
            </Text>
          </View>
        </Reveal>
      </View>
    </ToolScreen>
  );
}
