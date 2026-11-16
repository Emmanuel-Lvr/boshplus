import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Btn, Chip, Col, Grid, Hero, IconBtn, Ico, K, KCard, KPill, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, Toggle, kp, type Tone } from '@/components/kit';
import { countryName, OllieLine, Sheet, Skeleton, roomSubjectLook, statusLabel, topicLabel } from '@/components/rooms/RoomUi';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { quizRoomApi } from '@/rooms/quiz/api';
import { COUNTRIES, type Country } from '@/rooms/quiz/rules';
import { claimRewards, useQuizRoomPrefs } from '@/rooms/quiz/store';
import type { HistoryGame, LiveStats, RoomCard } from '@/rooms/quiz/types';
import { useAccountId } from '@/rooms/useAccount';
import { useSettingsStore } from '@/store/settings';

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

  const p = kp();
  const live = data?.live ?? null;
  const pillStyle = { backgroundColor: 'rgba(255,255,255,0.14)' };

  return (
    <ToolScreen title={t('qr.title')} tool="room" fallback="/study-tools" right={account ? <IconBtn icon="history" label={t('qr.history')} onPress={() => go('/study-tools/rooms/history')} /> : undefined}>
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Rise>
          <Hero style={{ gap: 10 }}>
            <Image source={images.friends} contentFit="contain" style={{ width: '100%', height: 150 }} accessibilityLabel={t('qr.heroArt')} />
            <T k="h2" color="#fff" accessibilityRole="header">
              {t('qr.heroKicker')}
            </T>
            {live ? (
              <Row gap={6} wrap>
                <KPill lg bg={pillStyle.backgroundColor} fg="#fff" accessibilityLabel={t(live.students === 1 ? 'qr.studentsNowOne' : 'qr.studentsNow', { n: live.students })}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: K.mint }} />
                  <T k="lbl" size={14} lh={18} color="#fff">
                    {t(live.students === 1 ? 'qr.studentsNowOne' : 'qr.studentsNow', { n: live.students })}
                  </T>
                </KPill>
                <KPill lg bg={pillStyle.backgroundColor} fg="#fff" label={t(live.rooms === 1 ? 'qr.liveRoomsOne' : 'qr.liveRooms', { n: live.rooms })} />
                {live.countries > 0 ? <KPill lg bg={pillStyle.backgroundColor} fg="#fff" label={t('qr.countries', { n: live.countries })} /> : null}
              </Row>
            ) : account && !data ? (
              <Skeleton height={36} style={{ width: 200, backgroundColor: 'rgba(255,255,255,0.15)' }} />
            ) : null}
          </Hero>
        </Rise>

        {!account ? (
          <OllieLine text={t('qr.signInFirst')} />
        ) : earned ? (
          <OllieLine text={t('qr.rewardsAdded', { xp: earned.xp, coins: earned.coins })} tone="good" />
        ) : offline ? (
          <OllieLine text={t('qr.offlineHome')} tone="oops" />
        ) : null}

        <Rise delay={80}>
          <Col gap={8}>
            <Sect title={t('qr.challenge')} />
            <Grid cols={2}>
              <ActionTile gold icon="bolt" art="icon-quick-room" title={t('qr.quick')} body={t('qr.quickBody')} disabled={!account} onPress={() => go('/study-tools/rooms/quick')} />
              <ActionTile icon="travel_explore" art="explore" tone="blue" title={t('qr.explore')} body={t('qr.exploreBody')} disabled={!account} onPress={() => go('/study-tools/rooms/explore')} />
              <ActionTile icon="add_circle" art="room-create" tone="mint" title={t('qr.create')} body={t('qr.createBody')} disabled={!account} onPress={() => go('/study-tools/rooms/create')} />
              <ActionTile icon="key" art="room-join" tone="orange" title={t('qr.joinCode')} body={t('qr.joinCodeBody')} disabled={!account} onPress={() => go('/study-tools/rooms/join')} />
            </Grid>
          </Col>
        </Rise>

        {data?.mine ? (
          <KCard tight sel onPress={() => go(`/study-tools/rooms/${data.mine!.id}`)} accessibilityRole="button" accessibilityLabel={`${t('qr.youAreIn', { name: data.mine.name })}. ${t('qr.tapToGoBack')}`}>
            <Row gap={12}>
              <ArtIcon name="room-create" size={48} />
              <Col f1>
                <T k="b" w="800" numberOfLines={1}>
                  {t('qr.youAreIn', { name: data.mine.name })}
                </T>
                <T k="sm" color={p.sub}>
                  {t('qr.tapToGoBack')}
                </T>
              </Col>
              <Ms name="chevron_right" color={p.mute} />
            </Row>
          </KCard>
        ) : null}

        {data?.last || (summary && (summary.games > 0 || summary.coins > 0)) ? (
          <KCard
            tight
            style={{ gap: 10 }}
            onPress={data?.last ? () => go(`/study-tools/rooms/game?session=${data.last!.sessionId}`) : undefined}
            accessibilityRole={data?.last ? 'button' : undefined}
            accessibilityLabel={data?.last ? `${t('qr.lastGame', { rank: data.last.rank, n: data.last.players })}. ${data.last.name}, ${t('qr.pointsN', { n: data.last.score })}` : undefined}
          >
            {data?.last ? (
              <Row gap={12}>
                <ArtIcon name="alert-league" size={48} />
                <Col f1>
                  <T k="b" w="800" numberOfLines={1}>
                    {t('qr.lastGame', { rank: data.last.rank, n: data.last.players })}
                  </T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {data.last.name} · {t('qr.pointsN', { n: data.last.score })}
                  </T>
                </Col>
                <Ms name="chevron_right" color={p.mute} />
              </Row>
            ) : null}
            {summary && (summary.games > 0 || summary.coins > 0) ? (
              <Row gap={6} wrap>
                <KPill upper tone="blue" label={t('qr.gamesN', { n: summary.games })} />
                <KPill upper tone="gold" label={t('qr.winsN', { n: summary.wins })} />
                <KPill upper tone="orange" label={t('qr.coinsN', { n: summary.coins })} />
              </Row>
            ) : null}
          </KCard>
        ) : null}

        {data?.rooms.length ? (
          <Col gap={8}>
            <Sect title={t('qr.liveNow')} right={<LinkBtn label={t('qr.seeAll')} onPress={() => go('/study-tools/rooms/explore')} />} />
            <List>
              {data.rooms.map((r, i) => {
                const look = roomSubjectLook(r.subject);
                const waiting = r.status === 'waiting';
                return (
                  <RowI key={r.id} last={i === data.rooms.length - 1} onPress={() => go('/study-tools/rooms/explore')} accessibilityRole="button" accessibilityLabel={`${r.name}, ${t('qr.playersOf', { n: r.players, max: r.maxPlayers })}, ${statusLabel(t, r.status)}`}>
                    <Ico icon={look.icon} tone={look.tone} />
                    <Col f1>
                      <T k="b" w="800" numberOfLines={1}>
                        {r.name}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={1}>
                        {[topicLabel(t, r.topic), t('qr.nOfMax', { n: r.players, max: r.maxPlayers }), statusLabel(t, r.status).toLowerCase()].join(' · ')}
                      </T>
                    </Col>
                    {waiting ? (
                      <View pointerEvents="none">
                        <Btn sm label={t('qr.join')} style={{ paddingHorizontal: 16 }} />
                      </View>
                    ) : (
                      <KPill upper tone="mint" label={t('qr.live')} />
                    )}
                  </RowI>
                );
              })}
            </List>
          </Col>
        ) : null}

        <KCard tight onPress={() => go('/study-tools/room')} accessibilityRole="button" accessibilityLabel={`${t('qr.focusTogether')}. ${t('qr.focusTogetherBody')}`}>
          <Row gap={12}>
            <ArtIcon name="room" size={48} />
            <Col f1>
              <T k="b" w="800">
                {t('qr.focusTogether')}
              </T>
              <T k="sm" color={p.sub}>
                {t('qr.focusTogetherBody')}
              </T>
            </Col>
            <Ms name="chevron_right" color={p.mute} />
          </Row>
        </KCard>

        {account ? (
          <List>
            <RowI last>
              <Ico size="sm" icon="public" tone="grey" iconFill={false} />
              <Pressable accessibilityRole="button" accessibilityLabel={t('qr.flagTitle')} accessibilityHint={showFlag && country ? t('qr.flagOn', { country: countryName(country, language) }) : t('qr.flagOff')} onPress={() => setFlagSheet(true)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                <T k="b" w="800">
                  {t('qr.flagTitle')}
                </T>
                <T k="sm" color={p.sub}>
                  {showFlag && country ? t('qr.flagOn', { country: countryName(country, language) }) : t('qr.flagOff')}
                </T>
              </Pressable>
              <Toggle on={showFlag} label={t('qr.flagToggle')} onChange={(v) => setFlag(v, v ? (country ?? 'CM') : country)} />
            </RowI>
          </List>
        ) : null}
      </Col>

      <Sheet visible={flagSheet} onClose={() => setFlagSheet(false)} title={t('qr.flagTitle')}>
        <T k="sm" color={p.sub}>
          {t('qr.flagExplain')}
        </T>
        <Row gap={12} between style={{ minHeight: 52 }}>
          <T k="b" w="800" style={{ flex: 1 }}>
            {t('qr.flagToggle')}
          </T>
          <Toggle on={showFlag} label={t('qr.flagToggle')} onChange={(v) => setFlag(v, v ? (country ?? 'CM') : country)} />
        </Row>
        {showFlag ? (
          <Row gap={8} wrap>
            {COUNTRIES.map((c: Country) => (
              <Chip key={c} label={countryName(c, language)} on={c === country} onPress={() => setFlag(true, c)} />
            ))}
          </Row>
        ) : null}
      </Sheet>
    </ToolScreen>
  );
}

function ActionTile({ icon, art, tone, gold, title, body, onPress, disabled }: { icon: string; art?: ArtName; tone?: Tone; gold?: boolean; title: string; body: string; onPress: () => void; disabled?: boolean }) {
  return (
    <KCard tight onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} borderColor={gold ? K.gold : undefined} lipColor={gold ? '#E0A800' : undefined} style={{ gap: 6, opacity: disabled ? 0.5 : 1, minHeight: 128 }}>
      {art ? <ArtIcon name={art} size={48} /> : gold ? <Ico icon={icon} fill="gold" /> : <Ico icon={icon} tone={tone} />}
      <T k="b" w="800">
        {title}
      </T>
      <T k="sm" color={kp().sub}>
        {body}
      </T>
    </KCard>
  );
}
