import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Bounce } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { league, leagueRows, leagueYou, podium } from '@/data/community';
import { SampleNotice } from './SampleNotice';
import { useAcademicPath } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass } from '@/theme';

function Divider({ label, color }: { label: string; color: string }) {
  return (
    <View className="my-2 flex-row items-center gap-2 px-1">
      <View className="h-0.5 flex-1 bg-surface-variant" />
      <Text variant="label-sm" className="uppercase tracking-wider" style={{ color }}>
        {label}
      </Text>
      <View className="h-0.5 flex-1 bg-surface-variant" />
    </View>
  );
}

function Avatar({ index, size, radius }: { index: number; size: number; radius: number }) {
  return <Image source={images.avatars[index]} contentFit="cover" style={{ width: size, height: size, borderRadius: radius }} />;
}

function PodiumColumn({
  rank,
  name,
  xp,
  school,
  avatar,
  nameColor,
}: {
  rank: 2 | 3;
  name: string;
  xp: string;
  school: string;
  avatar: number;
  nameColor?: string;
}) {
  const second = rank === 2;
  return (
    <View className="min-w-0 flex-1 items-center">
      <View className="mb-2 items-center">
        <View
          className="z-10 h-7 w-7 items-center justify-center rounded-full"
          style={{ marginBottom: -8, backgroundColor: second ? colors['surface-container-highest'] : colors['surface-container-high'], boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
        >
          <Text variant="label-sm" weight="900">
            #{rank}
          </Text>
        </View>
        <LinearGradient
          colors={second ? [colors['surface-variant'], colors['outline-variant']] : [colors.primary, colors['primary-container']]}
          style={{ width: 56, height: 56, borderRadius: 16, padding: 2, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
        >
          <Avatar index={avatar} size={52} radius={14} />
        </LinearGradient>
      </View>
      <Text variant="label-lg" numberOfLines={1} className="w-full px-1 text-center" style={nameColor ? { color: nameColor } : undefined}>
        {name}
      </Text>
      <Text variant="stats-counter" className="mb-1 text-secondary" style={{ fontSize: 14, lineHeight: 20 }}>
        {xp}
      </Text>
      <View className="mb-2 max-w-full rounded bg-surface-container px-1.5 py-0.5">
        <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
          {school}
        </Text>
      </View>
      <View
        className="w-full items-center justify-center rounded-t-2xl p-2"
        style={{
          height: second ? 96 : 80,
          backgroundColor: second ? colors['surface-container'] : colors['surface-container-low'],
          boxShadow: `0 4px 0 0 ${colors['surface-dim']}`,
        }}
      >
        <Icon name={second ? 'workspace_premium' : 'military_tech'} size={second ? 28 : 26} color={second ? colors.outline : colors['on-surface-variant']} />
        <Text variant="stats-counter" style={{ color: second ? colors.outline : colors['on-surface-variant'] }}>
          {second ? '2nd' : '3rd'}
        </Text>
      </View>
    </View>
  );
}

export function LeagueView({ onSwitch }: { onSwitch: (v: 'league' | 'forum') => void }) {
  const router = useRouter();
  const { streak, level, name } = useProgress();
  // The league is the student's own academic path: everyone listed studies the same path.
  const cohort = pathInfo(useAcademicPath()).short;
  const [scope, setScope] = useState(league.activeScope);
  const [visible, setVisible] = useState(true);
  const { first, second, third } = podium;

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      bottomPad={112}
      overlay={
        <View pointerEvents="box-none" className="px-margin pb-2">
          <View
            className="w-full max-w-md gap-2.5 self-center rounded-2xl bg-surface-container-lowest p-3.5"
            style={{ boxShadow: `0 12px 32px rgba(25,25,48,0.16), 0 4px 0 0 ${colors['primary-fixed-dim']}` }}
          >
            <View className="flex-row items-center justify-between">
              <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                <View className="h-7 w-7 items-center justify-center rounded-full bg-primary-fixed">
                  <Text variant="label-md" weight="900" className="text-primary">
                    #{leagueYou.rank}
                  </Text>
                </View>
                <View className="min-w-0 flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="headline-sm" numberOfLines={1} className="shrink">
                      {`${name} (You)`}
                    </Text>
                    <View className="rounded bg-primary-fixed px-1.5">
                      <Text variant="label-sm" className="text-primary">
                        Lv {leagueYou.level}
                      </Text>
                    </View>
                  </View>
                  <Text variant="body-sm" weight="700" numberOfLines={1} className="text-tertiary">
                    {leagueYou.nudge}
                  </Text>
                </View>
              </View>
              <Text variant="stats-counter" className="text-secondary">
                {leagueYou.xp}
              </Text>
            </View>
            <TactileButton
              label="Play Drill (+100 XP)"
              tone="pill"
              size="md"
              edgeColor={colors['on-primary-fixed-variant']}
              trailingIcon="arrow_forward"
              onPress={() => router.push('/quiz')}
              style={{ height: 44 }}
            />
          </View>
        </View>
      }
    >
      <View className="px-margin pb-28">
        <View className="mb-3 mt-2 flex-row items-center justify-between rounded-xl bg-surface-container-low p-space-sm">
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <View className="h-7 w-7 items-center justify-center rounded-lg bg-surface-container-high">
              <Icon name="shield" size={18} color={colors['on-surface-variant']} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm" numberOfLines={1} style={{ lineHeight: 20 }}>
                {league.name}
              </Text>
              <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
                {league.week}
              </Text>
            </View>
          </View>
          <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
            <Icon name="timer" size={15} color={colors.tertiary} />
            <Text variant="label-md" weight="700" className="text-tertiary">
              {league.timeLeft}
            </Text>
          </View>
        </View>

        <View className="mb-3 flex-row gap-1 rounded-2xl bg-surface-container p-1" style={{ boxShadow: `0 2px 0 0 ${colors['surface-container-highest']}` }}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: true }}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-primary px-space-sm py-2.5"
            style={{ boxShadow: `0 3px 0 0 ${colors['on-primary-fixed-variant']}` }}
          >
            <Icon name="leaderboard" size={18} color={colors['on-primary']} />
            <Text variant="label-lg" className="text-on-primary">
              Weekly League
            </Text>
          </Pressable>
          <Pressable accessibilityRole="tab" onPress={() => onSwitch('forum')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-space-sm py-2.5">
            <Icon name="forum" size={18} color={colors['on-surface-variant']} />
            <Text variant="label-lg" className="text-on-surface-variant">
              Student Forum
            </Text>
          </Pressable>
        </View>

        <View className="mb-3">
          <SampleNotice what="rankings" />
        </View>

        <View className="mb-4 flex-row items-center justify-between gap-space-sm">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 6, paddingVertical: 2, paddingRight: 8 }}>
            {league.scopes.map((s) => {
              const on = scope === s;
              return (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setScope(s)}
                  className="rounded-full px-3 py-1.5"
                  style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container-highest'], boxShadow: on ? `0 2px 0 0 ${colors.primary}` : undefined }}
                >
                  <Text variant="label-md" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Visible on leaderboard' : 'Hidden from leaderboard'}
            onPress={() => setVisible((v) => !v)}
            className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-1"
          >
            <Icon name={visible ? 'visibility' : 'visibility_off'} size={14} color={colors['on-surface-variant']} />
            <Text variant="label-sm" className="text-on-surface-variant">
              {visible ? 'Visible' : 'Hidden'}
            </Text>
          </Pressable>
        </View>

        <LinearGradient
          colors={[colors['surface-container-low'], colors['surface-container'], colors['surface-container-low']]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ marginBottom: 20, padding: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, boxShadow: `0 3px 0 0 ${colors['surface-container-high']}` }}
        >
          <View className="h-8 w-8 items-center justify-center rounded-full bg-primary-fixed">
            <Icon name="upgrade" size={20} color={colors.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="headline-sm" style={{ lineHeight: 22 }}>
              {league.promo.title}
            </Text>
            <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {league.promo.text}
            </Text>
          </View>
          <View className="rounded-md bg-secondary-container px-2 py-0.5">
            <Text variant="label-sm" weight="900" className="tracking-wide text-on-secondary-container">
              {league.promo.tag}
            </Text>
          </View>
        </LinearGradient>

        {/* Podium */}
        <View className="mb-5 px-1 pb-4 pt-6">
          <View className="flex-row items-end justify-center" style={{ gap: 10 }}>
            <PodiumColumn rank={2} {...second} school={cohort} />

            <View className="min-w-0 flex-1 items-center" style={{ marginTop: -20 }}>
              <View className="mb-2 items-center">
                <Bounce>
                  <Text style={{ fontSize: 24, marginBottom: -4 }}>👑</Text>
                </Bounce>
                <LinearGradient
                  colors={[colors['secondary-container'], colors['secondary-fixed'], colors['secondary-container']]}
                  start={{ x: 0, y: 1 }}
                  end={{ x: 1, y: 0 }}
                  style={{ width: 64, height: 64, borderRadius: 16, padding: 4, boxShadow: '0 10px 15px rgba(0,0,0,0.1)' }}
                >
                  <Avatar index={first.avatar} size={56} radius={12} />
                </LinearGradient>
                <View
                  className="z-10 h-7 w-7 items-center justify-center rounded-full bg-secondary-container"
                  style={{ marginTop: -14, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
                >
                  <Text variant="label-sm" weight="900" className="text-on-secondary-container">
                    #1
                  </Text>
                </View>
              </View>
              <Text variant="headline-sm" numberOfLines={1} className="w-full px-1 text-center">
                {first.name}
              </Text>
              <Text variant="stats-counter" className="mb-1 text-secondary">
                {first.xp}
              </Text>
              <View className="mb-2 max-w-full rounded bg-primary-fixed px-1.5 py-0.5">
                <Text variant="label-sm" weight="700" numberOfLines={1} className="text-primary">
                  {cohort}
                </Text>
              </View>
              <LinearGradient
                colors={[colors['secondary-fixed'], 'rgba(253,199,58,0.3)']}
                style={{ width: '100%', height: 128, borderTopLeftRadius: 16, borderTopRightRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 8, boxShadow: '0 4px 0 0 #f4bf32' }}
              >
                <Icon name="trophy" size={32} color={colors.secondary} />
                <Text variant="stats-counter" className="text-secondary">
                  1st
                </Text>
                <Text variant="label-sm" numberOfLines={1} className="max-w-full px-1 text-center text-on-secondary-fixed">
                  {cohort}
                </Text>
              </LinearGradient>
            </View>

            <PodiumColumn rank={3} {...third} school={cohort} nameColor={colors.primary} />
          </View>
        </View>

        <Divider label="Advancement Cutoff (Top 5)" color={colors['on-surface-variant']} />

        <View className="mt-2 gap-2.5">
          {leagueRows
            .filter((r) => r.zone === 'advance')
            .map((r) => (
              <Row key={r.rank} row={r} />
            ))}
          <Divider label="Stay in Silver (Rows 6-15)" color={colors.outline} />
          {leagueRows
            .filter((r) => r.zone === 'stay')
            .map((r) => (
              <Row key={r.rank} row={r} muted />
            ))}
        </View>
      </View>
    </Screen>
  );
}

function Row({ row, muted }: { row: (typeof leagueRows)[number]; muted?: boolean }) {
  return (
    <View
      className="flex-row items-center justify-between rounded-2xl p-3"
      style={{
        backgroundColor: muted ? glass(0.8) : colors['surface-container-lowest'],
        opacity: muted ? 0.95 : 1,
        boxShadow: `0 3px 0 0 ${muted ? colors['surface-container'] : colors['surface-container-high']}`,
      }}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-3">
        <Text variant="headline-sm" className="w-6 text-center" style={{ color: muted ? colors.outline : colors['on-surface-variant'] }}>
          {row.rank}
        </Text>
        <View className="h-10 w-10 overflow-hidden rounded-xl bg-surface-container-high">
          <Image source={images.avatars[row.avatar]} contentFit="cover" style={{ width: '100%', height: '100%' }} />
        </View>
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1">
            <Text variant="headline-sm" numberOfLines={1} className="shrink">
              {row.name}
            </Text>
            {row.dot ? <View className="h-2 w-2 rounded-full bg-secondary-container" /> : null}
          </View>
          <Text variant="body-sm" className="text-on-surface-variant">
            Level {row.level}
          </Text>
        </View>
      </View>
      <View className="shrink-0 flex-row items-center gap-3">
        <View className="flex-row items-center gap-0.5">
          <Icon name="local_fire_department" size={17} color={colors.secondary} />
          <Text variant="stats-counter" className="text-secondary" style={{ fontSize: 14, lineHeight: 20 }}>
            {row.streak}
          </Text>
        </View>
        <Text variant="stats-counter" className="text-secondary" style={{ fontSize: 14, lineHeight: 20 }}>
          {row.xp}
        </Text>
      </View>
    </View>
  );
}
