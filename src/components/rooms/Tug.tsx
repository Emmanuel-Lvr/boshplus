import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { T } from '@/components/kit';
import { useGlide } from '@/components/room/glide';
import { studentPicture } from '@/components/room/students';
import { useT } from '@/i18n';
import type { Team } from '@/rooms/quiz/rules';
import type { RoomState } from '@/rooms/quiz/types';
import { secondsLeft, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';

import { teamName } from './Lobby';
import { LETTERS } from './Question';
import { WhyRow } from './Race';
import type { Before } from './scores';
import { TEAM_PAINT, seatsOf, useStageSize, type Seat } from './stage/look';
import { GoldClock, Middle, Plate, ReactionFlights, Reactions, Says, useBeats, useFraction } from './stage/parts';
import { Stage } from './stage/Stage';
import { StageFrame } from './stage/StageFrame';

const SPOTS = [46, 97, 148];

/** How far the rope has moved, in the design's points: a little for any lead, more for a big one, left for red. */
export function ropeAt(red: number, blue: number): number {
  const lead = blue - red;
  return lead === 0 ? 0 : Math.sign(lead) * Math.round(8 + (20 * Math.abs(lead)) / (Math.abs(lead) + 250));
}

function Puller({ seat, x, y, k, pulling, late }: { seat: Seat; x: number; y: number; k: number; pulling: boolean; late: number }) {
  const t = useT();
  const calm = useReducedMotion();
  const { player, paint } = seat;
  const side = player.team === 'red' ? -1 : 1;
  const v = useSharedValue(4);
  useEffect(() => {
    if (!calm && pulling) v.value = withDelay(late, withRepeat(withSequence(withTiming(15, { duration: 250 }), withTiming(4, { duration: 250 })), 3));
  }, [calm, late, pulling, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${side * v.value}deg` }] }));
  const w = 68 * k;
  return (
    <Animated.View style={[{ position: 'absolute', left: x - w / 2, top: y, width: w, alignItems: 'center', transformOrigin: '50% 100%', opacity: player.here && !player.left ? 1 : 0.5 }, style]}>
      <Image source={studentPicture(player.avatar)} contentFit="contain" style={{ width: w, height: w }} accessible={false} accessibilityIgnoresInvertColors />
      <View style={{ marginTop: 12 * k, width: 50 * k, height: 26 * k, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 2, backgroundColor: paint.bg, boxShadow: `0 3px 0 0 ${paint.lip}` }}>
        <T size={Math.max(11, 13 * k)} lh={17 * k} w="900" center color={paint.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1}>
          {player.you ? t('qr.you') : player.name}
        </T>
      </View>
    </Animated.View>
  );
}

/** Red against blue: every right answer pulls the rope. */
export function TugPage({ view, state, before, onLeave, onWhy }: { view: QuizRoomView; state: RoomState; before: Before; onLeave: () => void; onWhy: () => void }) {
  const t = useT();
  const size = useStageSize(560);
  const { k, w } = size;
  const [beat] = useBeats([700, 1700]);
  const f = useFraction(1500, beat >= 1);
  const seats = seatsOf(state.players, true);
  const now = { red: state.teams?.red.score ?? 0, blue: state.teams?.blue.score ?? 0 };
  const was = (team: Team) => seats.filter((s) => s.player.team === team).reduce((sum, s) => sum + (before[s.player.pid] ?? s.player.score), 0);
  const old = { red: Math.min(now.red, was('red')), blue: Math.min(now.blue, was('blue')) };
  const shown = { red: Math.round(old.red + (now.red - old.red) * f), blue: Math.round(old.blue + (now.blue - old.blue) * f) };
  const pull = useGlide((beat >= 1 ? ropeAt(now.red, now.blue) : ropeAt(old.red, old.blue)) * k, { ms: 1400 });
  const rope = useAnimatedStyle(() => ({ transform: [{ translateX: pull.value }] }));
  const leads = (s: { red: number; blue: number }): Team | null => (s.red === s.blue ? null : s.red > s.blue ? 'red' : 'blue');
  const mine = state.you?.role === 'spectator' ? null : (state.you?.team ?? null);
  const lead = leads(now);
  const line = beat < 2 ? t('qr.pull') : !lead ? t('qr.levelTeams') : !mine ? t('qr.teamFront', { team: teamName(t, lead) }) : lead !== mine ? t('qr.teamFront', { team: teamName(t, lead) }) : leads(old) === mine ? t('qr.yourTeamFront') : t('qr.yourTeamTakes');
  const gap = leads(shown);
  const seconds = secondsLeft(state.room.phaseEndsAt, view.nowMs);
  const group = (team: Team) => seats.filter((s) => s.player.team === team).slice(0, SPOTS.length);
  const at = (team: Team, i: number) => size.x(195 + (team === 'red' ? -1 : 1) * SPOTS[i]);
  const spotOf = (pid: string) => {
    for (const team of ['red', 'blue'] as const) {
      const i = group(team).findIndex((s) => s.player.pid === pid);
      if (i >= 0) return { x: at(team, i), y: size.y(282) };
    }
    return null;
  };
  const answer = state.reveal && state.question?.options ? `${LETTERS[state.reveal.correct]}. ${state.question.options[state.reveal.correct]}` : null;
  return (
    <StageFrame
      title={t('qr.tug')}
      backIcon="close"
      backLabel={t('qr.leaveQuiz')}
      onBack={onLeave}
      right={<GoldClock seconds={seconds} label={t('qr.nextIn', { s: seconds })} />}
      over={<ReactionFlights state={state} nowMs={view.nowMs} from={{ x: w / 2, y: size.h + 100 }} spotOf={spotOf} />}
      stage={
        <Stage size={size} floor={180}>
          {(['red', 'blue'] as const).map((team) => (
            <View key={team} style={{ position: 'absolute', left: team === 'red' ? 0 : w / 2, top: size.h - 180 * k, width: w / 2, height: 180 * k, backgroundColor: TEAM_PAINT[team].bg, opacity: 0.42 }} />
          ))}
          <View style={{ position: 'absolute', left: w / 2 - 4, top: size.h - 180 * k, width: 8, height: 180 * k, backgroundColor: '#ffffff' }} />
          {(['red', 'blue'] as const).map((team) => (
            <View key={team} accessible accessibilityLabel={`${teamName(t, team)}, ${t('qr.pointsN', { n: now[team] })}`} style={{ position: 'absolute', left: size.x(team === 'red' ? 20 : 204), top: size.y(112), width: 166 * k, height: 78 * k, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: TEAM_PAINT[team].bg, boxShadow: `0 5px 0 0 ${TEAM_PAINT[team].lip}` }}>
              <T size={15 * k} lh={19 * k} w="900" color="#ffffff" numberOfLines={1} maxFontSizeMultiplier={1.1}>
                {teamName(t, team)}
              </T>
              <T size={31 * k} lh={38 * k} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>
                {shown[team]}
              </T>
            </View>
          ))}
          <Svg width={30 * k} height={24 * k} viewBox="0 0 30 24" style={{ position: 'absolute', left: w / 2 - 15 * k, top: size.y(318) }}>
            <Path d="M3 2h24L15 22z" fill="#ffffff" />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: w, height: size.h }, rope]}>
            {(['red', 'blue'] as const).flatMap((team) => group(team).map((s, i) => <Puller key={s.player.pid} seat={s} x={at(team, i)} y={size.y(292)} k={k} pulling={beat === 1} late={team === 'red' ? 0 : 120} />))}
            <Svg width={560 * k} height={30 * k} viewBox="0 0 560 30" style={{ position: 'absolute', left: w / 2 - 280 * k, top: size.y(346) }}>
              <Path d="M0 15H560" stroke="#c98b45" strokeWidth={12} strokeLinecap="round" />
              <Path d="M4 15H556" stroke="#f0bb78" strokeWidth={5} strokeDasharray="10 8" />
              <Path d="M272 2h16v26h-16z" fill="#FFC93C" />
            </Svg>
          </Animated.View>
          <Middle top={size.y(474)}>
            <Plate big label={gap ? t('qr.leadsBy', { team: teamName(t, gap), n: Math.abs(shown.red - shown.blue) }) : t('qr.levelTeams')} />
          </Middle>
        </Stage>
      }
    >
      <Says size={19} title={line} sub={t('qr.ropeRule')} />
      <View style={{ height: 16 }} />
      <Reactions watcher={state.you?.role === 'spectator'} onReact={(kind) => void view.actions.react(kind)} />
      {answer ? <WhyRow text={answer} onPress={onWhy} /> : null}
    </StageFrame>
  );
}
