import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Bounce, PopIn, Reveal, useCountUp } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import type { LeagueBoard, LeagueRow } from '@/league/api';
import { nudgeFor, timeLeft, xpText } from '@/league/format';
import { useBoard } from '@/league/useBoard';
import { useT } from '@/i18n';
import { syncNow, waitForSync } from '@/sync';
import { useAcademicPath } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress } from '@/store/user';
import { colors } from '@/theme';
import { Avatar, ForumProblem, PostSkeleton } from './parts';

const ordinal = (n: number) => {
  if (useSettingsStore.getState().language === 'fr') return n === 1 ? '1er' : `${n}e`;
  return `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

function PodiumColumn({ row, place, school }: { row: LeagueRow | undefined; place: 2 | 3; school: string }) {
  const t = useT();
  const second = place === 2;
  // The podium builds up from third place to first.
  return (
    <Reveal index={second ? 3 : 1} step={110} className="min-w-0 flex-1 items-center" style={{ opacity: row ? 1 : 0.45 }}>
      <View className="mb-2 items-center">
        <View
          className="z-10 h-7 w-7 items-center justify-center rounded-full"
          style={{ marginBottom: -8, backgroundColor: second ? colors['surface-container-highest'] : colors['surface-container-high'], boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
        >
          <Text variant="label-sm" weight="900">
            {row ? `#${row.rank}` : '–'}
          </Text>
        </View>
        <LinearGradient
          colors={second ? [colors['surface-variant'], colors['outline-variant']] : [colors.primary, colors['primary-container']]}
          style={{ width: 56, height: 56, borderRadius: 16, padding: 2, boxShadow: '0 4px 6px rgba(0,0,0,0.1)', alignItems: 'center', justifyContent: 'center' }}
        >
          {row ? (
            <Avatar name={row.name} size={52} />
          ) : (
            <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-surface-container-lowest">
              <Icon name="person" size={24} color={colors.outline} />
            </View>
          )}
        </LinearGradient>
      </View>
      <Text variant="label-lg" numberOfLines={1} className="w-full px-1 text-center" style={row?.mine ? { color: colors.primary } : undefined}>
        {row ? row.name : t('league.openSpot')}
      </Text>
      <Text variant="stats-counter" className="mb-1 text-secondary" style={{ fontSize: 14, lineHeight: 20 }}>
        {row ? xpText(row.xp) : ' '}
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
          {row ? ordinal(row.rank) : second ? '2nd' : '3rd'}
        </Text>
      </View>
    </Reveal>
  );
}

function Podium({ rows, school }: { rows: LeagueRow[]; school: string }) {
  const t = useT();
  const first = rows[0];
  return (
    <View className="mb-5 px-1 pb-4 pt-6">
      <View className="flex-row items-end justify-center" style={{ gap: 10 }}>
        <PodiumColumn row={rows[1]} place={2} school={school} />

        <Reveal index={5} step={110} className="min-w-0 flex-1 items-center" style={{ marginTop: -20, opacity: first ? 1 : 0.45 }}>
          <View className="mb-2 items-center">
            <Bounce>
              <View style={{ marginBottom: -4 }}>
                <Icon name="crown" size={26} color={colors.secondary} />
              </View>
            </Bounce>
            <LinearGradient
              colors={[colors['secondary-container'], colors['secondary-fixed'], colors['secondary-container']]}
              start={{ x: 0, y: 1 }}
              end={{ x: 1, y: 0 }}
              style={{ width: 64, height: 64, borderRadius: 16, padding: 4, boxShadow: '0 10px 15px rgba(0,0,0,0.1)', alignItems: 'center', justifyContent: 'center' }}
            >
              {first ? (
                <Avatar name={first.name} size={56} />
              ) : (
                <View className="h-14 w-14 items-center justify-center rounded-full bg-surface-container-lowest">
                  <Icon name="person" size={28} color={colors.outline} />
                </View>
              )}
            </LinearGradient>
            <View className="z-10 h-7 w-7 items-center justify-center rounded-full bg-secondary-container" style={{ marginTop: -14, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
              <Text variant="label-sm" weight="900" className="text-on-secondary-container">
                {first ? `#${first.rank}` : '–'}
              </Text>
            </View>
          </View>
          <Text variant="headline-sm" numberOfLines={1} className="w-full px-1 text-center" style={first?.mine ? { color: colors.primary } : undefined}>
            {first ? first.name : t('league.openSpot')}
          </Text>
          <Text variant="stats-counter" className="mb-1 text-secondary">
            {first ? xpText(first.xp) : ' '}
          </Text>
          <View className="mb-2 max-w-full rounded bg-primary-fixed px-1.5 py-0.5">
            <Text variant="label-sm" weight="700" numberOfLines={1} className="text-primary">
              {school}
            </Text>
          </View>
          <LinearGradient
            colors={[colors['secondary-fixed'], 'rgba(253,199,58,0.3)']}
            style={{ width: '100%', height: 128, borderTopLeftRadius: 16, borderTopRightRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 8, boxShadow: '0 4px 0 0 #f4bf32' }}
          >
            <Icon name="trophy" size={32} color={colors.secondary} />
            <Text variant="stats-counter" className="text-secondary">
              {first ? ordinal(first.rank) : '1st'}
            </Text>
          </LinearGradient>
        </Reveal>

        <PodiumColumn row={rows[2]} place={3} school={school} />
      </View>
    </View>
  );
}

function Row({ row }: { row: LeagueRow }) {
  const t = useT();
  return (
    <View
      className="flex-row items-center justify-between rounded-2xl p-3"
      style={{
        backgroundColor: row.mine ? colors['primary-fixed'] : colors['surface-container-lowest'],
        boxShadow: `0 3px 0 0 ${row.mine ? colors['primary-fixed-dim'] : colors['surface-container-high']}`,
      }}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-3">
        <Text variant="headline-sm" className="w-7 text-center" style={{ color: colors['on-surface-variant'] }}>
          {row.rank}
        </Text>
        <Avatar name={row.name} size={40} />
        <View className="min-w-0 flex-1">
          <Text variant="headline-sm" numberOfLines={1} className="shrink">
            {row.mine ? t('league.you', { name: row.name }) : row.name}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('league.level', { n: row.level })}
          </Text>
        </View>
      </View>
      <Text variant="stats-counter" className="shrink-0 text-secondary" style={{ fontSize: 14, lineHeight: 20 }}>
        {xpText(row.xp)}
      </Text>
    </View>
  );
}

function YouCard({ board, name, level, onEarn }: { board: LeagueBoard; name: string; level: number; onEarn: () => void }) {
  const t = useT();
  const you = board.you;
  const xp = useCountUp(you?.xp ?? 0);
  if (!you) return null;
  return (
    <View className="w-full max-w-md gap-2.5 self-center rounded-2xl bg-surface-container-lowest p-3.5" style={{ boxShadow: `0 12px 32px rgba(25,25,48,0.16), 0 4px 0 0 ${colors['primary-fixed-dim']}` }}>
      <View className="flex-row items-center justify-between">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <View className="h-7 min-w-7 items-center justify-center rounded-full bg-primary-fixed px-1">
            <Text variant="label-md" weight="900" className="text-primary">
              {you.rank ? `#${you.rank}` : '–'}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-1.5">
              <Text variant="headline-sm" numberOfLines={1} className="shrink">
                {t('league.you', { name })}
              </Text>
              <View className="rounded bg-primary-fixed px-1.5">
                <Text variant="label-sm" className="text-primary">
                  Lv {level}
                </Text>
              </View>
            </View>
            <Text variant="body-sm" weight="700" numberOfLines={2} className="text-tertiary">
              {nudgeFor(you)}
            </Text>
          </View>
        </View>
        <Text variant="stats-counter" className="text-secondary">
          {xpText(xp)}
        </Text>
      </View>
      <TactileButton label={t('league.earn')} tone="pill" size="md" edgeColor={colors['on-primary-fixed-variant']} trailingIcon="arrow_forward" onPress={onEarn} style={{ height: 44 }} />
    </View>
  );
}

function JoinCard({ busy, onJoin }: { busy: boolean; onJoin: () => void }) {
  const t = useT();
  return (
    <View className="w-full max-w-md gap-2.5 self-center rounded-2xl bg-surface-container-lowest p-3.5" style={{ boxShadow: `0 12px 32px rgba(25,25,48,0.16), 0 4px 0 0 ${colors['primary-fixed-dim']}` }}>
      <View className="flex-row items-center gap-2">
        <Icon name="leaderboard" size={22} color={colors.primary} />
        <Text variant="headline-sm" className="flex-1">
          {t('league.joinTitle')}
        </Text>
      </View>
      <Text variant="body-sm" className="text-on-surface-variant">
        {t('league.joinBody')}
      </Text>
      <TactileButton label={busy ? t('league.joining') : t('league.join')} tone="pill" size="md" edgeColor={colors['on-primary-fixed-variant']} disabled={busy} onPress={onJoin} style={{ height: 44 }} />
    </View>
  );
}

export function LeagueView({ onSwitch }: { onSwitch: (v: 'league' | 'forum') => void }) {
  const router = useRouter();
  const t = useT();
  const { streak, level, name } = useProgress();
  const path = useAcademicPath();
  const cohort = pathInfo(path).short;
  const joined = useSettingsStore((s) => s.leagueJoined);
  const setJoined = useSettingsStore((s) => s.setLeagueJoined);
  const { status, board, error, refresh, reload } = useBoard(path);
  const [busy, setBusy] = useState(false);

  /** Joins or leaves, then waits for the account to hear about it so the board is right when it reloads. */
  async function choose(next: boolean) {
    setBusy(true);
    setJoined(next);
    syncNow();
    await waitForSync(8000);
    refresh();
    setBusy(false);
  }

  function confirmLeave() {
    Alert.alert(t('league.leaveTitle'), t('league.leaveBody'), [
      { text: t('league.stay'), style: 'cancel' },
      { text: t('league.leave'), style: 'destructive', onPress: () => void choose(false) },
    ]);
  }

  const rows = board?.rows ?? [];
  const showYou = joined && board?.you;

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      bottomPad={showYou || !joined ? 168 : 112}
      overlay={
        status === 'ready' && board ? (
          <View pointerEvents="box-none" className="px-margin pb-2">
            <PopIn key={joined ? 'you' : 'join'}>
              {joined ? <YouCard board={board} name={name} level={level} onEarn={() => router.push('/quiz')} /> : <JoinCard busy={busy} onJoin={() => void choose(true)} />}
            </PopIn>
          </View>
        ) : undefined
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
                {t('league.title', { course: cohort })}
              </Text>
              <Text variant="label-sm" numberOfLines={2} className="text-on-surface-variant">
                {board ? t('league.week', { n: board.week.number }) : t('league.thisWeek')}
              </Text>
            </View>
          </View>
          {board ? (
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
              <Icon name="timer" size={15} color={colors.tertiary} />
              <Text variant="label-md" weight="700" className="text-tertiary">
                {timeLeft(board.week.endsAt)}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="mb-3 flex-row gap-1 rounded-2xl bg-surface-container p-1" style={{ boxShadow: `0 2px 0 0 ${colors['surface-container-highest']}` }}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: true }}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-primary px-space-sm py-2.5"
            style={{ boxShadow: `0 3px 0 0 ${colors['on-primary-fixed-variant']}` }}
          >
            <Icon name="leaderboard" size={18} color={colors['on-primary']} />
            <Text variant="label-lg" numberOfLines={1} className="text-on-primary">
              {t('community.league')}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="tab" onPress={() => onSwitch('forum')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-space-sm py-2.5">
            <Icon name="forum" size={18} color={colors['on-surface-variant']} />
            <Text variant="label-lg" numberOfLines={1} className="text-on-surface-variant">
              {t('community.forum')}
            </Text>
          </Pressable>
        </View>

        <View className="mb-4 flex-row items-center justify-between gap-space-sm">
          <Text variant="label-sm" className="flex-1 text-on-surface-variant">
            {board ? t(board.total === 1 ? 'league.rankedOne' : 'league.ranked', { n: board.total, course: cohort }) : t('league.rankedIntro', { course: cohort })}
          </Text>
          {joined ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('league.visibleA11y')} disabled={busy} onPress={confirmLeave} className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-1">
              <Icon name="visibility" size={14} color={colors['on-surface-variant']} />
              <Text variant="label-sm" className="text-on-surface-variant">
                {t('league.visible')}
              </Text>
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-1">
              <Icon name="visibility_off" size={14} color={colors['on-surface-variant']} />
              <Text variant="label-sm" className="text-on-surface-variant">
                {t('league.notJoined')}
              </Text>
            </View>
          )}
        </View>

        {status === 'loading' ? (
          <View className="gap-space-md">
            <PostSkeleton />
            <PostSkeleton />
          </View>
        ) : null}

        {status === 'error' && error ? <ForumProblem offline={error.status === 0} message={error.message} onRetry={error.retryable ? reload : undefined} /> : null}

        {status === 'ready' && board && rows.length === 0 ? (
          <View className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
            <View className="mb-1 h-12 w-12 items-center justify-center rounded-full bg-surface-container">
              <Icon name="trophy" size={28} color={colors.primary} />
            </View>
            <Text variant="headline-sm" className="text-center">
              {t('league.emptyTitle')}
            </Text>
            <Text variant="body-sm" className="max-w-xs text-center text-on-surface-variant">
              {joined ? t('league.emptyJoined') : t('league.emptyNotJoined')}
            </Text>
          </View>
        ) : null}

        {status === 'ready' && rows.length > 0 ? (
          <>
            <Podium rows={rows} school={cohort} />
            <View className="gap-2.5">
              {rows.slice(3).map((r, i) => (
                <Reveal key={`${r.rank}-${r.name}-${i}`} index={i + 6}>
                  <Row row={r} />
                </Reveal>
              ))}
            </View>
            {board && board.you && board.you.rank !== null && !rows.some((r) => r.mine) && joined ? (
              <Text variant="label-sm" className="mt-3 text-center text-on-surface-variant">
                {t('league.outside', { rank: board.you.rank, n: rows.length })}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
