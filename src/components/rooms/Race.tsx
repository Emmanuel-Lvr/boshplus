import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich } from '@/components/kit/SoftParts';
import { cubic } from '@/components/moments/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import type { Player, RoomState } from '@/rooms/quiz/types';
import { secondsLeft, type QuizRoomView } from '@/rooms/quiz/useQuizRoom';

import { ordinal } from './ordinal';
import type { Before } from './scores';
import { LETTERS } from './Question';
import { OLLIE_FLAG, Pic } from './stage/art';
import { Kart } from './stage/Kart';
import { seatsOf, stageLook, useStageSize, type Paint } from './stage/look';
import { GoldClock, ReactionFlights, Reactions, Says, Tap, useBeats, useFraction } from './stage/parts';
import { Stage } from './stage/Stage';
import { StageFrame } from './stage/StageFrame';

const LANES = 6;
const LEFT = 104;

/** The lanes: the best six, and always you, in the order they were in before these points. */
export function lanesOf(players: Player[]): Player[] {
  const best = players.filter((p) => p.role !== 'spectator').sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const top = best.slice(0, LANES);
  const you = best.find((p) => p.you);
  const shown = you && !top.includes(you) ? [...top.slice(0, LANES - 1), you] : top;
  return shown.sort((a, b) => (a.prevRank ?? a.rank ?? 99) - (b.prevRank ?? b.rank ?? 99));
}

/** What the race did for you, in one line. */
export function raceLine(t: ReturnType<typeof useT>, players: Player[]): string {
  const playing = players.filter((p) => p.role !== 'spectator');
  const me = playing.find((p) => p.you);
  const lead = playing.find((p) => p.rank === 1);
  if (!me?.rank) return lead ? t('qr.nameLeads', { name: lead.name }) : t('qr.race');
  const was = me.prevRank ?? me.rank;
  const passed = playing.filter((p) => !p.you && p.rank && p.prevRank && p.prevRank < was && p.rank > me.rank!);
  if (passed.length === 1) return t('qr.passed1', { a: passed[0].name });
  if (passed.length === 2) return t('qr.passed2', { a: passed[0].name, b: passed[1].name });
  if (passed.length > 2) return t('qr.passedN', { n: passed.length });
  return me.rank === 1 ? t('qr.youLead') : t('qr.youArePlace', { place: ordinal(me.rank, t('qr.ordinals')) });
}

const Lane = memo(function Lane({ name, you, avatar, paint, faded, y, h, w, k, from, to, before, after, rank, go, f, up, odd }: { name: string; you: boolean; avatar: string | null; paint: Paint; faded: boolean; y: number; h: number; w: number; k: number; from: number; to: number; before: number; after: number; rank: number; go: boolean; f: number; up: number; odd: boolean }) {
  const t = useT();
  const p = kp();
  const c = stageLook();
  const calm = useReducedMotion();
  const v = useSharedValue(calm && go ? 1 : 0);
  useEffect(() => {
    if (go) v.value = calm ? 1 : withTiming(1, { duration: you ? 1800 : 1500, easing: Easing.linear });
  }, [calm, go, v, you]);
  const car = useAnimatedStyle(() => ({ transform: [{ translateX: from + (to - from) * cubic(0.45, 0.05, 0.25, 1.06, v.value) }] }));
  const dust = useAnimatedStyle(() => {
    const on = v.value > 0 && v.value < 0.85;
    const puff = (v.value * 4) % 1;
    return { opacity: on ? 0.8 * (1 - puff) : 0, transform: [{ translateX: -18 * puff }, { scale: 1 + 0.7 * puff }] };
  });
  const s = 0.92 * k * Math.min(1.2, h / (76 * k));
  return (
    <View style={{ position: 'absolute', left: 0, top: y, width: w, height: h, backgroundColor: odd ? c.road2 : c.road }}>
      <View style={{ position: 'absolute', left: LEFT * k + 8, right: 22 * k, top: h - 9 }}>
        <Svg width="100%" height={3}>
          <Path d="M0 1.500H600" stroke={c.dash} strokeWidth={3} strokeDasharray="9 7" opacity={0.8} />
        </Svg>
      </View>
      <View accessible accessibilityLabel={`${t('qr.rankA11y', { n: rank })}, ${name}, ${t('qr.pointsN', { n: after })}`} style={{ position: 'absolute', left: 0, top: 0, width: LEFT * k, height: h, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10 * k, backgroundColor: p.card, borderBottomWidth: 1.5, borderBottomColor: soft().line }}>
        <View style={{ width: 28 * k, height: 28 * k, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: paint.bg }}>
          <T size={16 * k} lh={21 * k} w="900" color={paint.ink} maxFontSizeMultiplier={1}>
            {rank}
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={14} lh={18} w="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.05}>
            {name}
          </T>
          <T size={14} lh={18} w="900" color={p.sub} numberOfLines={1} maxFontSizeMultiplier={1.05} style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(before + (after - before) * f)}
          </T>
        </View>
      </View>
      <Animated.View style={[{ position: 'absolute', left: LEFT * k + 8 * k, top: h - 62 * s - 5 }, car]}>
        <Animated.View style={[{ position: 'absolute', left: -14 * k, top: 42 * s, width: 15 * k, height: 11 * k, borderRadius: 8 * k, backgroundColor: '#ffffff' }, dust]} />
        <Kart avatar={avatar} paint={paint} s={s} roll={v} faded={faded} />
      </Animated.View>
      {up > 0 ? (
        <Animated.View entering={calm ? undefined : ZoomIn.springify().damping(13)} style={{ position: 'absolute', top: 8 * k, height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center', backgroundColor: '#0f7f45', ...(to + 84 * s + 80 > w - (LEFT + 30) * k ? { left: LEFT * k + 8 * k + Math.max(0, to - 66) } : { left: LEFT * k + 8 * k + to + 84 * s }) }}>
          <T size={13} lh={17} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
            {t('qr.upN', { n: up })}
          </T>
        </Animated.View>
      ) : null}
    </View>
  );
});

/** After each answer, everyone's points drive their kart along. The leader crosses the line at the last question. */
export function RacePage({ view, state, before, onLeave, onWhy }: { view: QuizRoomView; state: RoomState; before: Before; onLeave: () => void; onWhy: () => void }) {
  const t = useT();
  const size = useStageSize(844);
  const { k, w } = size;
  const [beat] = useBeats([700, 1850]);
  const f = useFraction(1500, beat >= 1);
  const seats = seatsOf(state.players);
  const lanes = lanesOf(state.players);
  const h = Math.round(Math.min(110, 456 / Math.max(1, lanes.length)) * k);
  const top = size.y(112);
  const kartW = 84 * 0.92 * k * Math.min(1.2, h / (76 * k));
  const far = w - (LEFT + 8) * k - kartW - 28 * k;
  const total = state.question?.total ?? state.room.questionCount;
  const done = (state.question?.index ?? 0) + 1;
  const last = done >= total;
  const lead = Math.max(1, ...lanes.map((p) => p.score));
  const leadBefore = Math.max(1, ...lanes.map((p) => before[p.pid] ?? 0));
  const place = (p: Player) => {
    const from = (far * (done - 1) * (before[p.pid] ?? 0)) / (total * leadBefore);
    return { from, to: Math.max(from, (far * done * p.score) / (total * lead)) };
  };
  const seconds = secondsLeft(state.room.phaseEndsAt, view.nowMs);
  const road = lanes.length * h;
  const watcher = state.you?.role === 'spectator';
  const spotOf = (pid: string) => {
    const i = lanes.findIndex((p) => p.pid === pid);
    return i < 0 ? null : { x: (LEFT + 8) * k + place(lanes[i]).to + 40 * k, y: top + i * h + 14 * k };
  };
  const answer = state.reveal && state.question?.options ? `${LETTERS[state.reveal.correct]}. ${state.question.options[state.reveal.correct]}` : null;
  const says = <Says size={18} center={!last} title={beat < 2 ? t('qr.pointsComing') : raceLine(t, state.players)} sub={last ? t('qr.lastDone') : null} />;
  return (
    <StageFrame
      title={t('qr.race')}
      backIcon="close"
      backLabel={t('qr.leaveQuiz')}
      onBack={onLeave}
      right={<GoldClock seconds={seconds} label={t('qr.nextIn', { s: seconds })} />}
      over={<ReactionFlights state={state} nowMs={view.nowMs} from={{ x: w / 2, y: top + road + 100 }} spotOf={spotOf} />}
      stage={
        <View style={{ height: top + road + 20 }}>
          <Stage size={{ ...size, h: top + 10 }} floor={10} beams={false} sides={false} valance={false} />
          {lanes.map((p, i) => {
            const { from, to } = place(p);
            return (
              <Lane
                key={p.pid}
                name={p.you ? t('qr.you') : p.name}
                you={p.you}
                avatar={p.avatar}
                paint={seats.find((s) => s.player.pid === p.pid)!.paint}
                faded={p.left || !p.here}
                y={top + i * h}
                h={h}
                w={w}
                k={k}
                from={from}
                to={to}
                before={before[p.pid] ?? p.score}
                after={p.score}
                rank={(beat < 2 ? p.prevRank : null) ?? p.rank ?? i + 1}
                go={beat >= 1}
                f={f}
                up={beat >= 2 && p.you ? (p.prevRank ?? 0) - (p.rank ?? 0) : 0}
                odd={i % 2 === 1}
              />
            );
          })}
          <Svg width={18 * k} height={road} viewBox={`0 0 18 ${road / k}`} style={{ position: 'absolute', left: w - 28 * k, top }}>
            {Array.from({ length: Math.ceil(road / k / 9) * 2 }, (_, i) => (
              <Rect key={i} x={(i % 2) * 9} y={Math.floor(i / 2) * 9} width={9} height={9} fill={(Math.floor(i / 2) + i) % 2 ? '#ffffff' : '#22143f'} />
            ))}
          </Svg>
        </View>
      }
    >
      {last ? (
        <Row gap={14}>
          <Pic source={OLLIE_FLAG} w={86} h={92} />
          <View style={{ flex: 1 }}>{says}</View>
        </Row>
      ) : (
        says
      )}
      <View style={{ height: 16 }} />
      <Reactions watcher={watcher} onReact={(kind) => void view.actions.react(kind)} />
      {answer && !last ? <WhyRow text={answer} onPress={onWhy} /> : null}
    </StageFrame>
  );
}

/** The right answer again, and the way back to why. */
export function WhyRow({ text, onPress }: { text: string; onPress: () => void }) {
  const t = useT();
  return (
    <View style={{ marginTop: 16 }}>
      <Tap onPress={onPress} label={`${text}. ${t('qr.seeWhy')}`} style={{ minHeight: 56, paddingVertical: 8, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <ArtIcon name="ui-done" size={30} />
        <Rich text={text} size={16} lh={21} w="900" numberOfLines={2} style={{ flex: 1 }} />
        <T size={15} lh={20} w="900" color={soft().ink}>
          {t('qr.seeWhy')}
        </T>
      </Tap>
    </View>
  );
}
