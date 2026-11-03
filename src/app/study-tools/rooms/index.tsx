import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { images } from '@/assets';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { countryName, OllieLine, SectionTitle, Sheet, Skeleton, StatusTag, Tag, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi } from '@/rooms/quiz/api';
import { COUNTRIES, type Country } from '@/rooms/quiz/rules';
import { claimRewards, useQuizRoomPrefs } from '@/rooms/quiz/store';
import type { HistoryGame, LiveStats, RoomCard } from '@/rooms/quiz/types';
import { useAccountId } from '@/rooms/useAccount';
import { useSettingsStore } from '@/store/settings';
import { colors, game } from '@/theme';

interface HomeData {
  live: LiveStats | null;
  mine: { id: string; status: string; name: string } | null;
  last: HistoryGame | null;
  rooms: RoomCard[];
}

/**
 * Study Rooms: play quiz battles with students anywhere, or focus together. The numbers at the top are counted on the
 * server from real rooms; when the server cannot be reached the page still works and says nothing it does not know.
 */
export default function StudyRoomsHome() {
  const t = useT();
  const router = useRouter();
  useToolUsed('room');
  const account = useAccountId();
  const language = useSettingsStore((s) => s.language);
  const summary = useQuizRoomPrefs((s) => s.summary);
  const showFlag = useQuizRoomPrefs((s) => s.showFlag);
  const country = useQuizRoomPrefs((s) => s.country);
  const setFlag = useQuizRoomPrefs((s) => s.setFlag);
  const [data, setData] = useState<HomeData | null>(null);
  const [offline, setOffline] = useState(false);
  const [flagSheet, setFlagSheet] = useState(false);
  const [earned, setEarned] = useState<{ xp: number; coins: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!account) return undefined;
      let stale = false;
      (async () => {
        const [live, mine, history, explore] = await Promise.allSettled([quizRoomApi.live(), quizRoomApi.mine(), quizRoomApi.history(), quizRoomApi.explore({ sort: 'soon' })]);
        if (stale) return;
        setOffline([live, mine, history, explore].every((r) => r.status === 'rejected'));
        setData({
          live: live.status === 'fulfilled' ? live.value : null,
          mine: mine.status === 'fulfilled' ? mine.value : null,
          last: history.status === 'fulfilled' ? (history.value[0] ?? null) : null,
          rooms: explore.status === 'fulfilled' ? explore.value.rooms.slice(0, 3) : [],
        });
        // Rewards from games played (here or on another phone) are added once.
        try {
          const added = await claimRewards(quizRoomApi);
          if (!stale && added.xp > 0) setEarned({ xp: added.xp, coins: added.coins });
        } catch {
          // Tried again next time.
        }
      })();
      return () => {
        stale = true;
      };
    }, [account]),
  );

  const go = (path: string) => {
    haptic.tap();
    router.push(path as never);
  };

  return (
    <ToolScreen title={t('qr.title')} tool="room" fallback="/study-tools" right={account ? <HeaderButton icon="history" label={t('qr.history')} onPress={() => go('/study-tools/rooms/history')} /> : undefined}>
      <View className="gap-space-lg px-gutter pb-space-xl">
        <Reveal index={0}>
          <View className="overflow-hidden rounded-3xl px-space-md pt-space-md" style={{ backgroundColor: colors.hero, boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
            <Text variant="label-md" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {t('qr.heroKicker')}
            </Text>
            <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }} accessibilityRole="header">
              {data?.live && data.live.students > 0 ? t(data.live.students === 1 ? 'qr.studentsNowOne' : 'qr.studentsNow', { n: data.live.students }) : t('qr.heroTitle')}
            </Text>
            {data?.live ? (
              <View className="mt-2 flex-row flex-wrap gap-2">
                <HeroPill icon="radio_button_checked" text={t(data.live.rooms === 1 ? 'qr.liveRoomsOne' : 'qr.liveRooms', { n: data.live.rooms })} dot={game.mint} />
                {data.live.countries > 0 ? <HeroPill icon="public" text={t('qr.countries', { n: data.live.countries })} /> : null}
              </View>
            ) : account && !data ? (
              <Skeleton height={28} style={{ marginTop: 8, width: 200, backgroundColor: 'rgba(255,255,255,0.15)' }} />
            ) : null}
            <Image source={images.friends} contentFit="contain" style={{ width: '100%', height: 150, marginTop: 8 }} accessibilityLabel={t('qr.heroArt')} />
          </View>
        </Reveal>

        {!account ? (
          <OllieLine text={t('qr.signInFirst')} />
        ) : earned ? (
          <OllieLine text={t('qr.rewardsAdded', { xp: earned.xp, coins: earned.coins })} tone="good" />
        ) : offline ? (
          <OllieLine text={t('qr.offlineHome')} tone="oops" />
        ) : null}

        <Reveal index={1}>
          <View className="flex-row flex-wrap gap-3">
            <ActionTile icon="travel_explore" tint={colors['primary-fixed']} ink={colors.primary} title={t('qr.explore')} body={t('qr.exploreBody')} disabled={!account} onPress={() => go('/study-tools/rooms/explore')} />
            <ActionTile icon="bolt" tint="#FFF1C9" ink="#8a6200" title={t('qr.quick')} body={t('qr.quickBody')} disabled={!account} onPress={() => go('/study-tools/rooms/quick')} />
            <ActionTile icon="add_circle" tint={colors['tertiary-fixed']} ink={colors.tertiary} title={t('qr.create')} body={t('qr.createBody')} disabled={!account} onPress={() => go('/study-tools/rooms/create')} />
            <ActionTile icon="key" tint="#DCF7E6" ink="#15803d" title={t('qr.joinCode')} body={t('qr.joinCodeBody')} disabled={!account} onPress={() => go('/study-tools/rooms/join')} />
          </View>
        </Reveal>

        {data?.mine || data?.last ? (
          <View className="gap-2">
            <SectionTitle>{t('qr.continue')}</SectionTitle>
            {data.mine ? (
              <RowCard icon="groups" tint={colors['tertiary-fixed']} ink={colors['on-tertiary-fixed']} title={t('qr.youAreIn', { name: data.mine.name })} body={t('qr.tapToGoBack')} onPress={() => go(`/study-tools/rooms/${data.mine!.id}`)} />
            ) : null}
            {data.last ? (
              <RowCard
                icon="emoji_events"
                tint={colors['surface-container-lowest']}
                ink={colors['on-surface']}
                title={t('qr.lastGame', { rank: data.last.rank, n: data.last.players })}
                body={`${data.last.name} · ${t('qr.pointsN', { n: data.last.score })}`}
                onPress={() => go(`/study-tools/rooms/game?session=${data.last!.sessionId}`)}
              />
            ) : null}
          </View>
        ) : null}

        {data?.rooms.length ? (
          <View className="gap-2">
            <SectionTitle
              right={
                <Pressable accessibilityRole="link" onPress={() => go('/study-tools/rooms/explore')} className="min-h-[44px] justify-center px-1">
                  <Text variant="label-md" weight="900" style={{ color: colors.primary }}>
                    {t('qr.seeAll')}
                  </Text>
                </Pressable>
              }
            >
              {t('qr.liveNow')}
            </SectionTitle>
            {data.rooms.map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${r.name}, ${t('qr.playersOf', { n: r.players, max: r.maxPlayers })}`}
                onPress={() => go('/study-tools/rooms/explore')}
                className="min-h-[64px] flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest px-3 py-2"
                style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}
              >
                <Icon name="quiz" size={26} color={colors.primary} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-md" weight="900" numberOfLines={1}>
                    {r.name}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
                    {[levelLabel(r.level), subjectName(r.subject), topicLabel(t, r.topic)].join(' · ')} · {t('qr.playersOf', { n: r.players, max: r.maxPlayers })}
                  </Text>
                </View>
                <StatusTag status={r.status} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {summary && (summary.games > 0 || summary.coins > 0) ? (
          <View className="flex-row gap-2">
            <Tag icon="sports_esports" text={t('qr.gamesN', { n: summary.games })} />
            <Tag icon="emoji_events" text={t('qr.winsN', { n: summary.wins })} />
            <Tag icon="paid" text={t('qr.coinsN', { n: summary.coins })} color={game['yellow-edge']} />
          </View>
        ) : null}

        <View className="gap-2">
          <SectionTitle>{t('qr.moreWays')}</SectionTitle>
          <RowCard icon="self_improvement" tint={colors['surface-container']} ink={colors['on-surface']} title={t('qr.focusTogether')} body={t('qr.focusTogetherBody')} onPress={() => go('/study-tools/room')} />
          {account ? (
            <RowCard
              icon="flag"
              tint={colors['surface-container']}
              ink={colors['on-surface']}
              title={t('qr.flagTitle')}
              body={showFlag && country ? t('qr.flagOn', { country: countryName(country, language) }) : t('qr.flagOff')}
              onPress={() => setFlagSheet(true)}
            />
          ) : null}
        </View>
      </View>

      <Sheet visible={flagSheet} onClose={() => setFlagSheet(false)} title={t('qr.flagTitle')}>
        <Text variant="body-sm" className="text-on-surface-variant">
          {t('qr.flagExplain')}
        </Text>
        <View className="min-h-[52px] flex-row items-center gap-space-sm">
          <Text variant="body-md" weight="800" className="flex-1">
            {t('qr.flagToggle')}
          </Text>
          <Switch accessibilityLabel={t('qr.flagToggle')} value={showFlag} onValueChange={(v) => setFlag(v, v ? (country ?? 'CM') : country)} />
        </View>
        {showFlag ? (
          <View className="flex-row flex-wrap gap-2">
            {COUNTRIES.map((c: Country) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityState={{ selected: c === country }}
                accessibilityLabel={countryName(c, language)}
                onPress={() => setFlag(true, c)}
                className="min-h-[44px] justify-center rounded-full px-3"
                style={{ backgroundColor: c === country ? colors['primary-container'] : colors['surface-container-lowest'], borderWidth: 1, borderColor: c === country ? colors['primary-container'] : colors['outline-variant'] }}
              >
                <Text variant="label-md" weight="800" style={{ color: c === country ? colors['on-primary'] : colors['on-surface'] }}>
                  {countryName(c, language)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Sheet>
    </ToolScreen>
  );
}

function HeaderButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="h-12 w-12 items-center justify-center rounded-xl bg-surface-container">
      <Icon name={icon} size={24} color={colors.primary} />
    </Pressable>
  );
}

function HeroPill({ icon, text, dot }: { icon: string; text: string; dot?: string }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }}>
      {dot ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} /> : <Icon name={icon} size={16} color={colors['on-primary']} />}
      <Text variant="label-md" weight="800" style={{ color: colors['on-primary'] }}>
        {text}
      </Text>
    </View>
  );
}

function ActionTile({ icon, tint, ink, title, body, onPress, disabled }: { icon: string; tint: string; ink: string; title: string; body: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={body}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[124px] gap-2 rounded-3xl bg-surface-container-lowest p-3.5"
      style={{ flexBasis: '46%', flexGrow: 1, borderWidth: 1, borderColor: colors['outline-variant'], boxShadow: `0 4px 0 0 ${colors['outline-variant']}`, opacity: disabled ? 0.5 : 1 }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: tint }}>
        <Icon name={icon} size={26} color={ink} />
      </View>
      <Text variant="body-md" weight="900">
        {title}
      </Text>
      <Text variant="label-md" className="text-on-surface-variant">
        {body}
      </Text>
    </Pressable>
  );
}

function RowCard({ icon, tint, ink, title, body, onPress }: { icon: string; tint: string; ink: string; title: string; body: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-space-sm rounded-2xl px-3.5 py-2.5"
      style={{ backgroundColor: tint, borderWidth: tint === colors['surface-container-lowest'] ? 1 : 0, borderColor: colors['outline-variant'] }}
    >
      <Icon name={icon} size={26} color={ink === colors['on-surface'] ? colors.primary : ink} />
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="900" style={{ color: ink }}>
          {title}
        </Text>
        <Text variant="label-md" style={{ color: ink === colors['on-surface'] ? colors['on-surface-variant'] : ink }}>
          {body}
        </Text>
      </View>
      <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

