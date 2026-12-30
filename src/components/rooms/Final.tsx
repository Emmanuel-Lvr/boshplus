import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useGlide } from '@/components/room/glide';
import { SoftBtn } from '@/components/room/PanelParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { quizRoomApi } from '@/rooms/quiz/api';
import { roomTopics } from '@/rooms/quiz/bank';
import { climbIn, inPile, saveMisses } from '@/rooms/quiz/misses';
import type { Award } from '@/rooms/quiz/rules';
import { claimRewards } from '@/rooms/quiz/store';
import type { GameDetail, RematchKind, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';

import { LOBBY_PLACES } from './Lobby';
import { ordinal } from './ordinal';
import { TeamDot, TeamScores, secondsText } from './QuizStage';
import { Sheet, SheetRow } from './RoomUi';
import { ClimbMedal, Coin, Pic } from './stage/art';
import { seatsOf, useStageSize } from './stage/look';
import { GoRow, Middle, Plate, Says, Tap, useBeats, useFraction } from './stage/parts';
import { Stage } from './stage/Stage';
import { StageFrame } from './stage/StageFrame';
import { Stand } from './stage/Stand';
import { Winners, WinnersLine } from './Winners';

type Scene = 'podium' | 'rewards' | 'again';

/** After the last question: the winners, what you take home, and the next battle. */
export function FinalPages({ view, state, live, onLeave }: { view: QuizRoomView; state: RoomState; live: boolean; onLeave: () => void }) {
  const t = useT();
  const p = kp();
  const { bottom, top } = useSafeAreaInsets();
  const [scene, setScene] = useState<Scene>('podium');
  const [all, setAll] = useState(false);
  const [game, setGame] = useState<GameDetail | null>(null);
  const final = state.final!;
  const me = final.standings.find((x) => x.you);
  const claimed = useRef(false);

  // The rewards go into the student's XP once (the server will not hand them out again), whatever page they leave from.
  useEffect(() => {
    if (claimed.current) return;
    claimed.current = true;
    claimRewards(quizRoomApi).catch(() => {});
  }, []);

  // Every question missed goes to Fix my mistakes, once per game. Without signal it is tried the next time this page opens.
  const { sessionId } = final;
  const { level, subject } = state.room;
  const label = t('qr.battleLabel');
  const played = !!me;
  useEffect(() => {
    if (!played) return undefined;
    let stale = false;
    quizRoomApi.game(sessionId).then(
      (g) => {
        saveMisses({ level, subject }, label, sessionId, g.questions);
        if (!stale) setGame(g);
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [label, level, played, sessionId, subject]);

  if (scene === 'rewards' && me) return <Rewards state={state} game={game} live={live} onAgain={() => setScene('again')} onClose={() => setScene('podium')} onLeave={onLeave} onShare={() => share(t, state)} />;
  if (scene === 'again') return <Again view={view} state={state} onLeave={onLeave} onBack={() => setScene(me ? 'rewards' : 'podium')} />;
  return (
    <>
      <Winners state={state} live={live}>
        {(done) => (
          <View style={{ flex: 1, marginTop: -8, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: soft().page, paddingHorizontal: 16, paddingTop: 22, paddingBottom: Math.max(16, bottom), justifyContent: 'space-between' }}>
            <WinnersLine state={state} done={done} />
            <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, opacity: done ? 1 : 0 }} pointerEvents={done ? 'auto' : 'none'} accessibilityElementsHidden={!done} importantForAccessibility={done ? 'auto' : 'no-hide-descendants'}>
              <SoftBtn label={t('qr.allResults')} onPress={() => setAll(true)} />
              <View style={{ flex: 1.5 }}>
                <Btn tone="gold" label={me ? t('qr.seeRewards') : t('qr.leave')} onPress={() => (me ? setScene('rewards') : onLeave())} />
              </View>
            </View>
          </View>
        )}
      </Winners>
      <View style={{ position: 'absolute', left: 16, top: top + 6 }}>
        <RoundBtn icon="close" label={t('qr.leaveRoom')} onPress={onLeave} />
      </View>
      <Sheet visible={all} onClose={() => setAll(false)} title={t('qr.allResults')}>
        {state.teams && state.room.mode === 'teams' ? <TeamScores teams={state.teams} winner={final.winnerTeam} /> : null}
        <SoftCard style={{ paddingVertical: 2, paddingHorizontal: 12 }}>
          {final.standings.map((x, i) => (
            <Row key={`${x.pid}:${x.rank}:${x.name}`} gap={10} accessible accessibilityLabel={`${t('qr.rankA11y', { n: x.rank })}, ${x.you ? t('qr.you') : x.name}, ${t('qr.pointsN', { n: x.score })}, ${x.accuracy}%`} style={{ minHeight: 60, opacity: x.left ? 0.6 : 1, borderBottomWidth: i === final.standings.length - 1 ? 0 : 1.5, borderBottomColor: soft().line }}>
              <T size={17} lh={22} w="900" color={p.sub} center style={{ width: 24 }}>
                {x.rank}
              </T>
              <StudentAvatar id={x.avatar} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Row gap={6}>
                  <T size={16} lh={20} w="900" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.you ? t('qr.you') : x.name}
                  </T>
                  {x.team ? <TeamDot team={x.team} /> : null}
                </Row>
                <T size={13} lh={17} w="700" color={p.sub}>
                  {t('qr.standLine', { n: x.correct, total: state.room.questionCount, time: secondsText(x.avgMs) })}
                </T>
              </View>
              <T size={16} lh={20} w="900">
                {x.score}
              </T>
            </Row>
          ))}
        </SoftCard>
        {me ? <Btn sm tone="lilac" icon="ios_share" label={t('qr.share')} onPress={() => share(t, state)} /> : null}
      </Sheet>
    </>
  );
}

function share(t: ReturnType<typeof useT>, state: RoomState) {
  const { standings } = state.final!;
  const me = standings.find((x) => x.you);
  if (!me) return;
  void Share.share({ message: t('qr.shareResult', { place: t('qr.placeN', { n: me.rank, total: standings.length }), room: state.room.name, score: me.score, accuracy: me.accuracy }) }).catch(() => {});
}

const AWARD_ART: Record<Award, ArtName | null> = { speed_demon: 'icon-quick-room', brain_master: 'ui-hint', unstoppable: 'ui-streak', sharp_shooter: 'ui-star', most_improved: null };

/** One medal, turned over like a card. */
function Medal({ award, sub, show, late, wide }: { award: Award; sub: string; show: boolean; late: number; wide: boolean }) {
  const t = useT();
  const calm = useReducedMotion();
  const v = useSharedValue(show ? 1 : 0);
  const first = useRef(show);
  useEffect(() => {
    if (first.current || !show) return;
    v.value = calm ? 1 : withDelay(late, withSequence(withTiming(1.06, { duration: 380 }), withTiming(1, { duration: 170 })));
  }, [calm, late, show, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value === 0 ? 0 : 1, transform: [{ perspective: 500 }, { rotateY: `${-100 * (1 - v.value)}deg` }] }));
  const art = AWARD_ART[award];
  const name = t(`qr.award.${award}` as StringKey);
  return (
    <Animated.View accessible accessibilityLabel={`${name}: ${sub}`} style={[{ flexGrow: 1, flexBasis: wide ? '30%' : '45%', minWidth: 0 }, style]}>
      <SoftCard style={{ flexGrow: 1, minHeight: 130, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
        {art ? <ArtIcon name={art} size={54} /> : <ClimbMedal size={56} />}
        <T size={15} lh={19} w="900" center style={{ marginTop: 5 }} maxFontSizeMultiplier={1.15}>
          {name}
        </T>
        <T size={13} lh={17} w="700" center color={kp().sub} maxFontSizeMultiplier={1.15}>
          {sub}
        </T>
      </SoftCard>
    </Animated.View>
  );
}

const RAYS = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5;
  const pt = (b: number) => `${(150 + 150 * Math.cos(b)).toFixed(0)} ${(150 + 150 * Math.sin(b)).toFixed(0)}`;
  return `M150 150L${pt(a - 0.13)}L${pt(a + 0.13)}Z`;
}).join('');

/** The chest opens: XP, coins, medals, and what to look at again. */
function Rewards({ state, game, live, onAgain, onClose, onLeave, onShare }: { state: RoomState; game: GameDetail | null; live: boolean; onAgain: () => void; onClose: () => void; onLeave: () => void; onShare: () => void }) {
  const t = useT();
  const router = useRouter();
  const calm = useReducedMotion();
  const size = useStageSize(316);
  const { k } = size;
  const final = state.final!;
  const me = final.standings.find((x) => x.you)!;
  const [beat] = useBeats([1100, 1100], live);
  const xp = final.rewards.reduce((sum, r) => sum + r.xp, 0);
  const coins = final.rewards.reduce((sum, r) => sum + r.coins, 0);
  const f = useFraction(900, beat >= 1);
  const missed = me.wrong + me.unanswered;
  const saved = inPile(state.room.level) && missed > 0 && me.correct + me.wrong > 0;

  const chest = useSharedValue(0);
  const squash = useSharedValue(1);
  const spin = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    if (beat === 0) chest.value = withDelay(200, withRepeat(withSequence(withTiming(-4, { duration: 100 }), withTiming(4, { duration: 200 }), withTiming(0, { duration: 100 })), 2));
    if (beat === 1) {
      squash.value = withSequence(withTiming(0.9, { duration: 90 }), withTiming(1.07, { duration: 180 }), withTiming(1, { duration: 200 }));
      spin.value = withTiming(36, { duration: 4000 });
    }
  }, [beat, calm, chest, spin, squash]);
  const box = useAnimatedStyle(() => ({ transform: [{ rotate: `${chest.value}deg` }, { scaleY: squash.value }] }));
  const glow = useGlide(beat >= 1 ? 1 : 0, { ms: 400 });
  const rays = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ rotate: `${spin.value}deg` }] }));
  const out = useGlide(beat >= 1 ? 1 : 0, { ms: 450 });
  const left = useAnimatedStyle(() => ({ opacity: out.value, transform: [{ translateX: 110 * k * (1 - out.value) }, { translateY: 30 * (1 - out.value) }] }));
  const right = useAnimatedStyle(() => ({ opacity: out.value, transform: [{ translateX: -110 * k * (1 - out.value) }, { translateY: 30 * (1 - out.value) }] }));

  const climb = game ? climbIn(game.questions, me.rank) : null;
  const kind = t('qr.ordinals');
  const why = (a: Award) =>
    a === 'unstoppable' ? t('qr.inARow', { n: me.longestStreak }) : a === 'most_improved' && climb ? t('qr.fromTo', { a: ordinal(climb, kind), b: ordinal(me.rank, kind) }) : t(`qr.awardWhy.${a}` as StringKey);
  const stat = (value: string, label: string) => (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center' }}>
      <T size={19} lh={25} w="900" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
        {value}
      </T>
      <T size={13} lh={17} w="700" color={kp().sub} center maxFontSizeMultiplier={1.15}>
        {label}
      </T>
    </View>
  );
  const total = me.correct + me.wrong + me.unanswered;
  const review = () => router.push(`/study-tools/rooms/game?session=${final.sessionId}` as never);
  return (
    <StageFrame
      title={t('qr.myRewards')}
      backLabel={t('qr.back')}
      onBack={onClose}
      right={<RoundBtn icon="ios_share" label={t('qr.share')} onPress={onShare} />}
      stage={
        <Stage size={size} floor={56} beams={false}>
          <Animated.View style={[{ position: 'absolute', left: size.x(45), top: size.y(50), width: 300 * k, height: 300 * k }, rays]}>
            <Svg width="100%" height="100%" viewBox="0 0 300 300">
              <Path d={RAYS} fill="#ffffff" opacity={0.14} />
            </Svg>
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: size.x(105), top: size.y(104), transformOrigin: '50% 100%' }, box]}>
            <Pic source={images.chest as number} w={180 * k} h={186 * k} />
          </Animated.View>
          {xp > 0 ? (
            <Animated.View style={[{ position: 'absolute', left: 14, top: size.y(196) }, left]}>
              <Plate big label={`+${Math.round(xp * f)} XP`}>
                <ArtIcon name="icon-xp" size={24} />
              </Plate>
            </Animated.View>
          ) : null}
          {coins > 0 ? (
            <Animated.View accessible accessibilityLabel={`+${t('qr.coinsN', { n: coins })}`} style={[{ position: 'absolute', right: 14, top: size.y(196) }, right]}>
              <Plate big label={`+${Math.round(coins * f)}`}>
                <Coin size={24} />
              </Plate>
            </Animated.View>
          ) : null}
        </Stage>
      }
      footer={
        <>
          <Btn tone="gold" label={t('qr.playAgainShort')} onPress={onAgain} />
          <Row gap={10} style={{ marginTop: 9 }}>
            <SoftBtn label={t('qr.allAnswers')} onPress={review} />
            <SoftBtn label={t('qr.leave')} onPress={onLeave} />
          </Row>
        </>
      }
    >
      <View style={{ gap: 13 }}>
        {me.awards.length ? (
          <Row gap={10} wrap style={{ alignItems: 'stretch' }}>
            {me.awards.map((a, i) => (
              <Medal key={a} award={a} sub={why(a)} show={beat >= 2} late={i * 300} wide={me.awards.length !== 2 && me.awards.length !== 4} />
            ))}
          </Row>
        ) : null}
        <SoftCard style={{ paddingVertical: 13, paddingHorizontal: 6 }}>
          <Row>
            {stat(t('qr.nOfTotal', { n: me.correct, total }), t('qr.rightWord'))}
            {stat(secondsText(me.avgMs), t('qr.perAnswer'))}
            {stat(String(me.longestStreak), t('qr.bestStreak'))}
          </Row>
        </SoftCard>
        {missed > 0 ? (
          <GoRow
            art="mistakes"
            title={t(missed === 1 ? 'qr.lookAgainOne' : 'qr.lookAgain', { n: missed })}
            sub={saved ? t('qr.savedIn') : t('qr.lookAgainBody')}
            onPress={saved ? () => router.push('/mistakes') : review}
          />
        ) : null}
      </View>
    </StageFrame>
  );
}

/** The same room again: the host chooses what comes next, and everyone sees who stays. */
function Again({ view, state, onLeave, onBack }: { view: QuizRoomView; state: RoomState; onLeave: () => void; onBack: () => void }) {
  const t = useT();
  const size = useStageSize(376);
  const { room } = state;
  const host = state.you?.host === true;
  const [kind, setKind] = useState<RematchKind>('new');
  const [topic, setTopic] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const topics = roomTopics(room.level, room.subject).filter((x) => x !== room.topic);
  const seats = seatsOf(state.players);
  const stay = seats.filter((s) => s.player.here && !s.player.left);
  const start = async () => {
    setBusy(true);
    await view.actions.rematch(kind, kind === 'topic' ? topic : undefined);
    setBusy(false);
  };
  const choices: { kind: RematchKind; art: ArtName; title: string; sub: string }[] = [
    { kind: 'new', art: 'ui-sparkles', title: t('qr.rematch.new'), sub: t('qr.rematch.newBody') },
    { kind: 'same', art: 'mistakes', title: t('qr.rematch.same'), sub: t('qr.rematch.sameBody') },
    { kind: 'harder', art: 'ui-streak', title: t('qr.rematch.harder'), sub: t('qr.rematch.harderBody') },
    ...(topics.length ? [{ kind: 'topic' as const, art: 'explore' as ArtName, title: t('qr.rematch.topic'), sub: kind === 'topic' && topic ? topic : t('qr.rematch.topicBody') }] : []),
  ];
  return (
    <>
      <StageFrame
        title={t('qr.playAgainShort')}
        backLabel={t('qr.back')}
        onBack={onBack}
        stage={
          <Stage size={size} floor={150}>
            {[3, 4, 1, 2, 0].map((i) => {
              const seat = seats[i];
              if (!seat) return null;
              const [x, y] = LOBBY_PLACES[i];
              const here = stay.includes(seat);
              return <Stand key={seat.player.pid} avatar={seat.player.avatar} name={seat.player.you ? t('qr.you') : seat.player.name} paint={seat.paint} x={size.x(x)} y={size.y(y - 24)} s={0.8 * size.k} on={here} faded={!here} rise delay={i * 90} label={`${seat.player.you ? t('qr.you') : seat.player.name}${here ? '' : `, ${t('qr.away')}`}`} />;
            })}
          </Stage>
        }
        over={
          <Middle top={size.h - 16 - 18}>
            <Plate label={t('qr.stayOf', { n: stay.length, total: seats.length })} />
          </Middle>
        }
        footer={
          host ? (
            <Btn tone={busy ? 'off' : 'gold'} disabled={busy} label={busy ? t('qr.preparing') : t('qr.startNext')} onPress={() => void start()} />
          ) : (
            <Row>
              <SoftBtn label={t('qr.leave')} onPress={onLeave} />
            </Row>
          )
        }
      >
        {host ? (
          <View style={{ gap: 14, paddingTop: 8 }}>
            <Says size={21} title={t('qr.whatNext')} sub={t('qr.sameRoom')} />
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {choices.map((c) => (
                <View key={c.kind} style={{ flexGrow: 1, flexBasis: '45%' }}>
                  <Tap role="radio" selected={kind === c.kind} label={`${c.title}, ${c.sub}`} onPress={() => (c.kind === 'topic' ? setPicking(true) : setKind(c.kind))} style={{ minHeight: 82, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                    <ArtIcon name={c.art} size={40} />
                    <View style={{ flex: 1 }}>
                      <T size={15} lh={19} w="900" color={kind === c.kind ? '#ffffff' : undefined}>
                        {c.title}
                      </T>
                      <T size={13} lh={17} w="700" color={kind === c.kind ? '#ffffff' : kp().sub} numberOfLines={2}>
                        {c.sub}
                      </T>
                    </View>
                  </Tap>
                </View>
              ))}
            </View>
            <T size={15} lh={20} w="700" center color={kp().sub}>
              {t('qr.onlyHost')}
            </T>
          </View>
        ) : (
          <Says size={21} title={t('qr.hostChooses')} sub={t('qr.waitingForHostAgain')} />
        )}
      </StageFrame>
      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('qr.rematch.topic')}>
        {topics.map((x) => (
          <SheetRow
            key={x}
            icon="menu_book"
            label={x}
            onPress={() => {
              setTopic(x);
              setKind('topic');
              setPicking(false);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
