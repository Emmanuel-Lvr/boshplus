import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, FadeIn, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ConfettiRain } from '@/components/game/ConfettiRain';
import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { cubic, kf } from '@/components/moments/kit';
import { useGlide } from '@/components/room/glide';
import { studentPicture } from '@/components/room/students';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import type { RoomState, Standing } from '@/rooms/quiz/types';

import { teamName } from './Lobby';
import { ordinal } from './ordinal';
import { PLATE, TEAM_PAINT, stageLook, useStageSize, type StageSize } from './stage/look';
import { Middle, Plate, Says, useBeats } from './stage/parts';
import { Stage } from './stage/Stage';

const HEIGHT = 640;
const BASE = 600;
const CONFETTI = 22;

type Beat = 'wait' | 'third' | 'second' | 'block' | 'jump' | 'done';
const BEAT_MS: Record<Beat, number> = { wait: 700, third: 1500, second: 1500, block: 1000, jump: 1200, done: 0 };
const PLACES = {
  first: { x: 195, h: 206, bg: '#FFC93C', lip: '#d9a313' },
  second: { x: 72, h: 154, bg: '#b9bdd6', lip: '#8b90ad' },
  third: { x: 318, h: 114, bg: '#d98a3c', lip: '#a9611c' },
} as const;

/** Jumps up from behind the block (`height` tall), turns a little in the air and lands on it. */
function useJump(show: boolean, delay: number, height: number) {
  const calm = useReducedMotion();
  const v = useSharedValue(show ? 1 : 0);
  const first = useRef(show);
  useEffect(() => {
    if (first.current || !show) return;
    v.value = calm ? 1 : withDelay(delay, withTiming(1, { duration: 750, easing: Easing.linear }));
  }, [calm, delay, show, v]);
  return useAnimatedStyle(() => {
    const p = v.value * 100;
    return {
      opacity: kf(p, 100, [[0, 0], [10, 1]]),
      transform: [{ translateY: kf(p, 100, [[0, height], [55, -70], [82, 0]], (x) => { 'worklet'; return cubic(0.3, 0.5, 0.4, 1, x); }) }, { rotate: `${kf(p, 100, [[0, 0], [55, -8], [82, 0]])}deg` }, { scaleY: kf(p, 100, [[55, 1], [82, 0.9], [100, 1]]) }],
    };
  });
}

function Student({ avatar, x, y, w, from, show, delay }: { avatar: string | null; x: number; y: number; w: number; from: number; show: boolean; delay: number }) {
  const style = useJump(show, delay, from);
  return (
    <Animated.View style={[{ position: 'absolute', left: x - w / 2, top: y - w * 0.9, width: w, height: w * 0.9 }, style]}>
      <Image source={studentPicture(avatar)} contentFit="contain" contentPosition="bottom" style={{ width: '100%', height: '100%' }} accessible={false} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

function Block({ size, place, x: seat, show }: { size: StageSize; place: keyof typeof PLACES; x: Standing; show: boolean }) {
  const { x, h, bg, lip } = PLACES[place];
  const { k } = size;
  const v = useGlide(show ? 0 : 1, { ms: 550 });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: v.value * h * k * 1.05 }] }));
  return (
    <View style={{ position: 'absolute', left: size.x(x) - 60 * k, top: size.y(BASE - h), width: 120 * k, height: h * k, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14, alignItems: 'center', backgroundColor: bg, borderBottomWidth: 6 * k, borderBottomColor: lip }, style]}>
        <View style={{ alignSelf: 'stretch', height: 12 * k, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: '#ffffff', opacity: 0.35 }} />
        <T size={42 * k} lh={50 * k} w="900" color="#2f2300" maxFontSizeMultiplier={1}>
          {seat.rank}
        </T>
        <T size={15 * k} lh={19 * k} w="900" color="#2f2300" maxFontSizeMultiplier={1}>
          {seat.score}
        </T>
      </Animated.View>
    </View>
  );
}

/** Those who are not on the podium clap from the front row. */
function Crowd({ people, size, clap }: { people: Standing[]; size: StageSize; clap: boolean }) {
  const { k } = size;
  const xs = people.length === 1 ? [195] : people.length === 2 ? [110, 280] : [59, 195, 331];
  return people.slice(0, 3).map((p, i) => <Clapper key={i} avatar={p.avatar} x={size.x(xs[i])} y={size.y(588)} w={74 * k} go={clap} late={i * 130} />);
}

function Clapper({ avatar, x, y, w, go, late }: { avatar: string | null; x: number; y: number; w: number; go: boolean; late: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (go && !calm) v.value = withDelay(late, withRepeat(withSequence(withTiming(-12, { duration: 210 }), withTiming(0, { duration: 210 })), 5));
  }, [calm, go, late, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: v.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x - w / 2, top: y, width: w, height: w * 0.95 }, style]}>
      <Image source={studentPicture(avatar)} contentFit="contain" style={{ width: '100%', height: '100%' }} accessible={false} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

function Drop({ show, children, x, y }: { show: boolean; children: React.ReactNode; x: number; y: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(show ? 1 : 0);
  const first = useRef(show);
  useEffect(() => {
    if (first.current || !show) return;
    v.value = calm ? 1 : withTiming(1, { duration: 700, easing: Easing.linear });
  }, [calm, show, v]);
  const style = useAnimatedStyle(() => {
    const p = v.value * 100;
    return { opacity: kf(p, 100, [[0, 0], [40, 1]]), transform: [{ translateY: kf(p, 100, [[0, -240], [60, 0], [78, -12], [100, 0]]) }, { rotate: `${kf(p, 100, [[0, -30], [60, 0], [78, 6], [100, 0]])}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: x, top: y }, style]}>{children}</Animated.View>;
}

/** The headline over the stage. It changes as the winners come on, and never says a name before that student is there. */
function Headline({ size, text }: { size: StageSize; text: string }) {
  return (
    <Middle top={size.y(50)}>
      <Animated.View key={text} entering={FadeIn.duration(250)} accessibilityLiveRegion="polite" style={{ minHeight: 46 * size.k, maxWidth: size.w - 132, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 6, borderRadius: 23, backgroundColor: kp().card, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
        <T size={20} lh={26} w="900" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.15} accessibilityRole="header">
          {text}
        </T>
      </Animated.View>
    </Middle>
  );
}

/** Which three stand on the podium. With a draw the first place is shared: both blocks say 1. */
export function podiumOf(standings: Standing[]) {
  const [first, second, third] = [...standings].sort((a, b) => a.rank - b.rank || b.score - a.score);
  return { first, second: second as Standing | undefined, third: third as Standing | undefined };
}

export interface WinnersProps {
  state: RoomState;
  /** The game ended while this student was here: play the ceremony. Otherwise show how it ended. */
  live: boolean;
  /** The buttons and words under the stage, once everything has been shown. */
  children: (done: boolean) => React.ReactNode;
}

/** The end of a battle: third, second, and then the winner. A tap goes straight to the end. */
export function Winners({ state, live, children }: WinnersProps) {
  return state.room.mode === 'teams' && state.teams ? <TeamEnd state={state} live={live}>{children}</TeamEnd> : <Podium state={state} live={live}>{children}</Podium>;
}

function useFanfare(done: boolean, won: boolean) {
  const told = useRef(false);
  useEffect(() => {
    if (!done || told.current) return;
    told.current = true;
    if (won) {
      haptic.success();
      playSound('levelUp');
    } else playSound('complete');
  }, [done, won]);
}

function Podium({ state, live, children }: WinnersProps) {
  const t = useT();
  const calm = useReducedMotion();
  const size = useStageSize(HEIGHT);
  const { k } = size;
  const { standings } = state.final!;
  const { first, second, third } = podiumOf(standings);
  const steps: Beat[] = (['wait', 'third', 'second', 'block', 'jump', 'done'] as const).filter((b) => (b !== 'third' || third) && (b !== 'second' || second));
  const [beat, skip] = useBeats(steps.slice(0, -1).map((b) => BEAT_MS[b]), live);
  const at = (b: Beat) => steps.includes(b) && beat >= steps.indexOf(b);
  const done = at('done');
  const me = standings.find((x) => x.you);
  const won = me?.rank === 1 && standings.length > 1;
  useFanfare(done, won);
  const name = (x: Standing) => (x.you ? t('qr.you') : x.name);
  const shared = !!first && second?.rank === 1;
  const headline = !first
    ? t('qr.gameOver')
    : done
      ? standings.length < 2
        ? t('qr.gameOver')
        : shared
          ? t('qr.sharedFirst')
          : won
            ? t('qr.champion')
            : t('qr.nameWins', { name: first.name })
      : at('block')
        ? t('qr.winnerIs')
        : at('second')
          ? t('qr.secondPlace', { name: name(second!) })
          : at('third')
            ? t('qr.thirdPlace', { name: name(third!) })
            : t('qr.hereWinners');
  const rest = standings.filter((x) => x !== first && x !== second && x !== third);
  const nameAt = (x: Standing, place: keyof typeof PLACES, show: boolean) =>
    show ? (
      <Animated.View entering={calm || !live ? undefined : ZoomIn.delay(700).duration(250)} style={{ position: 'absolute', left: size.x(PLACES[place].x) - 60 * k, top: size.y(BASE - PLACES[place].h - (place === 'first' ? 140 : 134)), width: 120 * k, alignItems: 'center' }}>
        <Plate label={name(x)} />
      </Animated.View>
    ) : null;
  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      <Pressable
        onPress={skip}
        disabled={done}
        accessible={done}
        accessibilityRole="image"
        accessibilityLabel={done ? t('qr.podiumA11y', { first: first ? name(first) : '-', second: second ? name(second) : '-', third: third ? name(third) : '-' }) : undefined}
      >
        <Stage size={size} floor={90}>
          {at('block') ? (
            <Animated.View entering={calm || !live ? undefined : FadeIn.duration(500)} style={{ position: 'absolute', left: 0, top: 0 }}>
              <Svg width={size.w} height={size.h}>
                <Path d={`M${size.x(178)} ${size.y(60)}H${size.x(212)}L${size.x(284)} ${size.y(BASE - 200)}H${size.x(106)}Z`} fill="#FFE9A8" opacity={0.32} />
              </Svg>
            </Animated.View>
          ) : null}
          {/* The students come first, so each one pops up from behind its block. */}
          {third ? <Student avatar={third.avatar} x={size.x(PLACES.third.x)} y={size.y(BASE - PLACES.third.h)} w={116 * k} from={PLACES.third.h * k} show={at('third')} delay={300} /> : null}
          {second ? <Student avatar={second.avatar} x={size.x(PLACES.second.x)} y={size.y(BASE - PLACES.second.h)} w={116 * k} from={PLACES.second.h * k} show={at('second')} delay={300} /> : null}
          {first ? <Student avatar={first.avatar} x={size.x(PLACES.first.x)} y={size.y(BASE - PLACES.first.h)} w={116 * k} from={PLACES.first.h * k} show={at('jump')} delay={200} /> : null}
          {third ? <Block size={size} place="third" x={third} show={at('third')} /> : null}
          {second ? <Block size={size} place="second" x={second} show={at('second')} /> : null}
          {first ? <Block size={size} place="first" x={first} show={at('block')} /> : null}
          {third ? nameAt(third, 'third', at('third')) : null}
          {second ? nameAt(second, 'second', at('second')) : null}
          {first ? nameAt(first, 'first', at('jump')) : null}
          {standings.length > 1 ? (
            <Drop show={done} x={size.x(163)} y={size.y(BASE - 206 - 198)}>
              <ArtIcon name="ui-crown" size={64 * k} />
            </Drop>
          ) : null}
          {rest.length ? <Crowd people={rest} size={size} clap={done && live} /> : null}
          {done && won && live && !calm ? <ConfettiRain count={CONFETTI} bursts={1} /> : null}
        </Stage>
        <Headline size={size} text={headline} />
      </Pressable>
      {children(done)}
    </View>
  );
}

function TeamEnd({ state, live, children }: WinnersProps) {
  const t = useT();
  const calm = useReducedMotion();
  const size = useStageSize(HEIGHT);
  const { k } = size;
  const final = state.final!;
  const winner = final.winnerTeam;
  const [beat, skip] = useBeats([700, 1500], live);
  const done = beat >= 2;
  const won = !!winner && final.standings.some((x) => x.you && x.team === winner);
  useFanfare(done, won);
  const best = [...final.standings].sort((a, b) => a.rank - b.rank);
  // A draw: the best of each team stand together.
  const up = (winner ? best.filter((x) => x.team === winner) : [best.find((x) => x.team === 'red'), best.find((x) => x.team === 'blue')].filter((x): x is Standing => !!x)).slice(0, 3);
  const xs = up.length === 1 ? [195] : up.length === 2 ? [135, 255] : [195, 95, 295];
  const paint = winner ? TEAM_PAINT[winner] : { bg: PLATE, lip: '#120a26', ink: '#ffffff' };
  const v = useGlide(beat >= 1 ? 0 : 1, { ms: 600 });
  const block = useAnimatedStyle(() => ({ transform: [{ translateY: v.value * 136 * k }] }));
  const show = beat >= 1;
  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      <Pressable onPress={skip} disabled={done} accessible={false}>
        <Stage size={size} floor={120}>
          {up.map((x, i) => (
            <Student key={`${x.pid}:${i}`} avatar={x.avatar} x={size.x(xs[i])} y={size.y(392)} w={106 * k} from={128 * k} show={show} delay={200 + i * 140} />
          ))}
          <View style={{ position: 'absolute', left: size.x(24), top: size.y(390), width: 342 * k, height: 130 * k, overflow: 'hidden' }}>
            <Animated.View style={[{ flex: 1, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: paint.bg, borderBottomWidth: 6 * k, borderBottomColor: paint.lip }, block]}>
              <View style={{ height: 12 * k, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: '#ffffff', opacity: 0.3 }} />
              <T size={17 * k} lh={22 * k} w="900" center color={paint.ink} maxFontSizeMultiplier={1} style={{ position: 'absolute', left: 0, right: 0, top: 82 * k }}>
                {winner ? t('qr.pointsN', { n: state.teams![winner].score }) : t('qr.pointsN', { n: state.teams!.red.score })}
              </T>
            </Animated.View>
          </View>
          {show
            ? up.map((x, i) => (
                <Animated.View key={`${x.pid}:${i}`} entering={calm || !live ? undefined : FadeIn.delay(800).duration(250)} style={{ position: 'absolute', left: size.x(xs[i]) - 50 * k, top: size.y(414), width: 100 * k }}>
                  <T size={16 * k} lh={21 * k} w="900" center color={paint.ink} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {x.you ? t('qr.you') : x.name}
                  </T>
                </Animated.View>
              ))
            : null}
          {winner ? (
            <Drop show={done} x={size.x(147)} y={size.y(172)}>
              <ArtIcon name="ui-trophy" size={96 * k} />
            </Drop>
          ) : null}
          <Crowd people={winner ? best.filter((x) => x.team !== winner) : best.filter((x) => !up.includes(x))} size={{ ...size, y: (y) => size.y(y - 34) }} clap={done && live} />
          {done && won && live && !calm ? <ConfettiRain count={CONFETTI} bursts={1} /> : null}
        </Stage>
        <Headline size={size} text={!show ? t('qr.winnerTeamIs') : winner ? t('qr.teamWins', { team: teamName(t, winner) }) : t('qr.teamDraw')} />
      </Pressable>
      {children(done)}
    </View>
  );
}

/** How it ended, in one line and one under it. */
export function WinnersLine({ state, done }: { state: RoomState; done: boolean }) {
  const t = useT();
  const { standings, winnerTeam } = state.final!;
  const me = standings.find((x) => x.you);
  const sub = t('qr.finalSub', { q: state.room.questionCount, p: standings.length });
  if (!done) return <Says size={21} title={t('qr.hereWinners')} sub={sub} />;
  if (state.room.mode === 'teams' && state.teams) {
    const gap = Math.abs(state.teams.red.score - state.teams.blue.score);
    const won = !!winnerTeam && me?.team === winnerTeam;
    return <Says size={21} title={!winnerTeam ? t('qr.bothTeams') : won ? t('qr.teamWonBy', { n: gap }) : t('qr.teamNWonBy', { team: teamName(t, winnerTeam), n: gap })} sub={me ? t('qr.youBrought', { n: me.score }) : sub} />;
  }
  const { first, second } = podiumOf(standings);
  if (me && standings.length < 2) return <Says size={21} title={t('qr.scored', { n: me.score })} sub={t('qr.nQuestions', { n: state.room.questionCount })} />;
  const gap = first && second ? first.score - second.score : 0;
  if (!me) return <Says size={21} title={gap > 0 ? t('qr.nameWonBy', { name: first.name, n: gap }) : t('qr.gameOver')} sub={sub} />;
  if (me.rank === 1) return <Says size={21} title={gap > 0 ? t('qr.youWonBy', { n: gap }) : t('qr.youWon')} sub={sub} />;
  return <Says size={21} title={t('qr.youAreOf', { place: ordinal(me.rank, t('qr.ordinals')), total: standings.length })} sub={first.score > me.score ? t('qr.behind', { n: first.score - me.score, name: first.name }) : sub} />;
}
