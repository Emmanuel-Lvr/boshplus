import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Btn, Chip, Row, T, Toggle, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { countryName, OllieLine, RoomSubjectTile, Sheet, topicLabel } from '@/components/rooms/RoomUi';
import { OLLIE_HOST, Pic } from '@/components/rooms/stage/art';
import { GoRow, Tap, Trouble, useBeats } from '@/components/rooms/stage/parts';
import { paintAt, useStageSize } from '@/components/rooms/stage/look';
import { Stage } from '@/components/rooms/stage/Stage';
import { StageFrame } from '@/components/rooms/stage/StageFrame';
import { Stand } from '@/components/rooms/stage/Stand';
import { useToolUsed } from '@/components/studytools/parts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { COUNTRIES } from '@/rooms/quiz/rules';
import { claimRewards, sharedCountry, useQuizRoomPrefs } from '@/rooms/quiz/store';
import type { LiveStats, RoomCard } from '@/rooms/quiz/types';
import { useAccountId } from '@/rooms/useAccount';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

interface HomeData {
  live: LiveStats | null;
  mine: { id: string; status: string; name: string } | null;
  rooms: RoomCard[];
  /** When this was read: "starts in" counts from here. */
  at: number;
}

const HEIGHT = 318;
/** Who has a hand on the buzzer, step by step: a short warm-up when the page opens, then everyone stands ready. */
const WARM_UP = [1100, 450, 700, 500, 350, 1200];
const PRESSED = ['', '0', '01', '1', '0', '01', ''];

/**
 * Quiz Battles: a quiz show with students anywhere. The numbers and rooms here come from the server; when it cannot be
 * reached the page still works and says nothing it does not know.
 */
export default function QuizBattlesHome() {
  const t = useT();
  const router = useRouter();
  useToolUsed('room');
  const account = useAccountId();
  const language = useSettingsStore((s) => s.language);
  const avatar = useUserStore((s) => s.avatar);
  const summary = useQuizRoomPrefs((s) => s.summary);
  const showFlag = useQuizRoomPrefs((s) => s.showFlag);
  const country = useQuizRoomPrefs((s) => s.country);
  const setFlag = useQuizRoomPrefs((s) => s.setFlag);
  const [data, setData] = useState<HomeData | null>(null);
  const [offline, setOffline] = useState(false);
  const [settings, setSettings] = useState(false);
  const [earned, setEarned] = useState<{ xp: number; coins: number } | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const size = useStageSize(HEIGHT);
  const [beat] = useBeats(WARM_UP);

  useFocusEffect(
    useCallback(() => {
      if (!account) return undefined;
      let stale = false;
      (async () => {
        const [live, mine, explore] = await Promise.allSettled([quizRoomApi.live(), quizRoomApi.mine(), quizRoomApi.explore({ sort: 'soon' })]);
        if (stale) return;
        setOffline([live, mine, explore].every((r) => r.status === 'rejected'));
        setData({
          live: live.status === 'fulfilled' ? live.value : null,
          mine: mine.status === 'fulfilled' ? mine.value : null,
          rooms: explore.status === 'fulfilled' ? explore.value.rooms.slice(0, 3) : [],
          at: Date.now(),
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

  const go = (path: string) => router.push(path as never);

  const join = async (card: RoomCard) => {
    if (joining) return;
    setJoining(card.id);
    setTrouble(null);
    try {
      const a = await quizRoomApi.join({ room: card.id }, { spectate: card.status !== 'waiting' && card.players >= card.maxPlayers, country: sharedCountry() });
      haptic.success();
      go(`/study-tools/rooms/${a.state.room.id}`);
    } catch (e) {
      haptic.error();
      setTrouble(e instanceof QuizRoomError ? e.message : t('qr.err.generic'));
    } finally {
      setJoining(null);
    }
  };

  const p = kp();
  const live = data?.live ?? null;
  const rooms = data?.rooms ?? [];
  // Ollie runs the show between you and whoever is hosting the next open battle.
  const seats = [
    { x: 72, avatar, name: t('qr.you'), paint: paintAt(0) },
    { x: 318, avatar: rooms[0]?.hostAvatar ?? 'scientist', name: rooms[0]?.hostName ?? '?', paint: paintAt(1) },
  ];

  return (
    <>
      <StageFrame
        title={t('qr.title')}
        backLabel={t('qr.back')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/study-tools' as never))}
        right={account ? <RoundBtn icon="settings" label={t('qr.settings')} onPress={() => setSettings(true)} /> : undefined}
        stage={
          <Stage size={size} floor={58}>
            <View style={{ position: 'absolute', left: size.x(195) - 76 * size.k, top: size.y(128) }}>
              <Pic source={OLLIE_HOST} w={152 * size.k} h={164 * size.k} />
            </View>
            {seats.map((s, i) => (
              <Stand key={i} avatar={s.avatar} name={s.name} paint={s.paint} x={size.x(s.x)} y={size.y(308)} s={0.92 * size.k} rise delay={i * 120} on={(PRESSED[beat] ?? '').includes(String(i))} />
            ))}
          </Stage>
        }
      >
        {data?.mine ? (
          <View style={{ marginBottom: 14 }}>
            <GoRow art="room-create" title={t('qr.youAreIn', { name: data.mine.name })} sub={t('qr.tapToGoBack')} onPress={() => go(`/study-tools/rooms/${data.mine!.id}`)} />
          </View>
        ) : null}
        <Btn tone="gold" icon="bolt" iconFill label={t('qr.quick')} accessibilityLabel={`${t('qr.quick')}. ${t('qr.quickBody')}`} disabled={!account} onPress={() => go('/study-tools/rooms/quick')} />
        <T size={15} lh={20} w="700" center color={p.sub} style={{ marginTop: 9 }}>
          {live && live.students > 1 ? t('qr.studentsNow', { n: live.students }) : t('qr.quickBody')}
        </T>
        <Row gap={10} style={{ marginTop: 14 }}>
          <Tile art="room-create" title={t('qr.tileCreate')} sub={t('qr.tileCreateSub')} disabled={!account} onPress={() => go('/study-tools/rooms/create')} />
          <Tile art="room-join" title={t('qr.tileJoin')} sub={t('qr.tileJoinSub')} disabled={!account} onPress={() => go('/study-tools/rooms/join')} />
          <Tile art="explore" title={t('qr.tileExplore')} sub={t('qr.tileExploreSub')} disabled={!account} onPress={() => go('/study-tools/rooms/explore')} />
        </Row>

        {!account || earned || offline ? (
          <View style={{ marginTop: 14 }}>
            {!account ? <OllieLine text={t('qr.signInFirst')} /> : earned ? <OllieLine text={t('qr.rewardsAdded', { xp: earned.xp, coins: earned.coins })} tone="good" /> : <OllieLine text={t('qr.offlineHome')} tone="oops" />}
          </View>
        ) : null}
        {trouble ? (
          <View style={{ marginTop: 14 }}>
            <Trouble text={trouble} />
          </View>
        ) : null}

        {rooms.length ? (
          <>
            <Row between style={{ marginTop: 16 }}>
              <T size={19} lh={24} w="900" accessibilityRole="header">
                {t('qr.liveNow')}
              </T>
              <Btn sm tone="ghost" label={t('qr.seeAll')} onPress={() => go('/study-tools/rooms/explore')} style={{ marginBottom: 0 }} />
            </Row>
            <SoftCard style={{ paddingVertical: 0, paddingHorizontal: 14 }}>
              {rooms.map((r, i) => (
                <OpenRoom key={r.id} card={r} at={data!.at} last={i === rooms.length - 1} busy={joining !== null} onJoin={() => void join(r)} />
              ))}
            </SoftCard>
          </>
        ) : null}

        {account ? (
          <View style={{ marginTop: 14 }}>
            <GoRow
              art="ui-trophy"
              title={t('qr.history')}
              sub={summary && summary.games > 0 ? t(summary.games === 1 ? 'qr.recordLineOne' : 'qr.recordLine', { games: summary.games, wins: summary.wins, coins: summary.coins }) : undefined}
              onPress={() => go('/study-tools/rooms/history')}
            />
          </View>
        ) : null}
        <View style={{ marginTop: 10 }}>
          <GoRow art="room" title={t('qr.focusTogether')} sub={t('qr.focusTogetherBody')} onPress={() => go('/study-tools/room')} />
        </View>
      </StageFrame>

      <Sheet visible={settings} onClose={() => setSettings(false)} title={t('qr.settings')}>
        <Row gap={12} between style={{ minHeight: 52 }}>
          <View style={{ flex: 1 }}>
            <T k="b" w="800">
              {t('qr.flagTitle')}
            </T>
            <T k="sm" color={p.sub}>
              {showFlag && country ? t('qr.flagOn', { country: countryName(country, language) }) : t('qr.flagOff')}
            </T>
          </View>
          <Toggle on={showFlag} label={t('qr.flagToggle')} onChange={(v) => setFlag(v, v ? (country ?? 'CM') : country)} />
        </Row>
        {showFlag ? (
          <Row gap={8} wrap>
            {COUNTRIES.map((c) => (
              <Chip key={c} label={countryName(c, language)} on={c === country} onPress={() => setFlag(true, c)} />
            ))}
          </Row>
        ) : null}
        <T k="sm" color={p.sub}>
          {t('qr.flagExplain')}
        </T>
      </Sheet>
    </>
  );
}

function Tile({ art, title, sub, onPress, disabled }: { art: ArtName; title: string; sub: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Tap label={`${title}. ${sub}`} disabled={disabled} onPress={onPress} style={{ minHeight: 112, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
        <ArtIcon name={art} size={52} />
        <T size={16} lh={20} w="900" center numberOfLines={1} maxFontSizeMultiplier={1.15}>
          {title}
        </T>
        <T size={13} lh={17} w="700" center color={kp().sub} numberOfLines={2} maxFontSizeMultiplier={1.15}>
          {sub}
        </T>
      </Tap>
    </View>
  );
}

function OpenRoom({ card, at, last, busy, onJoin }: { card: RoomCard; at: number; last: boolean; busy: boolean; onJoin: () => void }) {
  const t = useT();
  const waiting = card.status === 'waiting';
  const watch = !waiting && card.players >= card.maxPlayers;
  const startsIn = card.startsAt ? Math.max(0, Math.round((Date.parse(card.startsAt) - at) / 1000)) : null;
  const when = !waiting ? t('qr.status.playing').toLowerCase() : startsIn !== null ? t('qr.startsIn', { s: startsIn }) : t('qr.status.waiting').toLowerCase();
  return (
    <Row gap={10} style={{ minHeight: 64, paddingVertical: 8, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: soft().line }}>
      <RoomSubjectTile subject={card.subject} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={16} lh={20} w="900" numberOfLines={1}>
          {card.name}
        </T>
        <T size={13} lh={17} w="700" color={kp().sub} numberOfLines={2}>
          {[t('qr.nOfMax', { n: card.players, max: card.maxPlayers }), when, topicLabel(t, card.topic)].join(' · ')}
        </T>
      </View>
      <Btn sm tone="lilac" label={t(watch ? 'qr.watch' : 'qr.join')} accessibilityLabel={t(watch ? 'qr.watchA11y' : 'qr.joinA11y', { name: card.name })} disabled={busy} onPress={onJoin} style={{ marginBottom: 0 }} />
    </Row>
  );
}
