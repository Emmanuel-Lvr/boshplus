import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { SlideInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import type { Player, RoomState } from '@/rooms/quiz/types';
import type { QuizRoomView } from '@/rooms/quiz/useQuizRoom';
import { isDark } from '@/theme';

import { BULB, PLATE, seatsOf, stageLook, useStageSize, type Seat, type StageSize } from './stage/look';
import { GoldClock, Reactions, Says } from './stage/parts';
import { Stage } from './stage/Stage';
import { StageHeader } from './stage/StageFrame';
import { Stand } from './stage/Stand';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const BULBS = 34;
const ROW = 6;

/** The students on screen when there is room for a few: you, then the best placed of the others. */
export function frontRow(players: Player[], teams: boolean, max = ROW): Seat[] {
  const seats = seatsOf(players, teams);
  if (seats.length <= max) return seats;
  const others = seats.filter((s) => !s.player.you).sort((a, b) => (a.player.rank ?? 99) - (b.player.rank ?? 99));
  return [...seats.filter((s) => s.player.you), ...others].slice(0, max);
}

/** The bulbs round the question are the clock: they go out one by one, and turn green with the answer. */
function BulbFrame({ w, h, lit, done }: { w: number; h: number; lit: number; done: boolean }) {
  const per = 2 * (w + h);
  return (
    <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      {Array.from({ length: BULBS }, (_, i) => {
        const d = ((per * i) / BULBS + w / 2) % per;
        const [x, y] = d < w ? [d, 0] : d < w + h ? [w, d - w] : d < 2 * w + h ? [w - (d - w - h), h] : [0, h - (d - 2 * w - h)];
        const corner = (x < 7 || x > w - 7) && (y < 7 || y > h - 7) ? 4 : 0;
        const cx = Math.min(Math.max(x, 7), w - 7) + (x < 7 ? corner : -corner);
        const cy = Math.min(Math.max(y, 7), h - 7) + (y < 7 ? corner : -corner);
        return <Circle key={i} cx={cx} cy={cy} r={4.5} fill={done ? '#35e08a' : BULB} opacity={done || i >= BULBS - lit ? 1 : 0.2} />;
      })}
    </Svg>
  );
}

type Mark = 'idle' | 'mine' | 'faded' | 'right' | 'wrong' | 'other';

function Answer({ letter, text, mark, disabled, count, total, tall, onPress }: { letter: string; text: string; mark: Mark; disabled: boolean; count?: number; total: number; tall: number; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const dark = isDark();
  const [bg, ink, box, boxInk, lip] =
    mark === 'mine'
      ? ['#7c4dff', '#ffffff', '#ffffff', '#4a2bd1', '#5a2fd6']
      : mark === 'right'
        ? ['#159a55', '#ffffff', '#ffffff', '#0d5a33', '#0d733e']
        : mark === 'wrong'
          ? ['#ffe0e6', '#8f1130', '#c4224a', '#ffffff', '#f3b8c5']
          : [p.card, p.text, dark ? '#322a5e' : '#e6deff', s.ink, s.lip];
  const status = mark === 'right' ? t('qr.correctAnswer') : mark === 'wrong' ? t('qr.yourAnswerWrong') : mark === 'mine' ? t('qr.yourAnswer') : '';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ disabled, checked: mark === 'mine' }}
      accessibilityLabel={`${t('qr.answerA11y', { letter, text })}${status ? `, ${status}` : ''}${count !== undefined ? `, ${t('qr.choseA11y', { n: count })}` : ''}`}
      disabled={disabled}
      onPress={onPress}
      style={{ marginBottom: 4, opacity: mark === 'faded' ? 0.6 : mark === 'other' ? 0.72 : 1 }}
    >
      {({ pressed }) => (
        <View style={[{ minHeight: tall, borderRadius: 18, paddingVertical: 8, paddingLeft: 11, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: bg }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${lip}` }]}>
          <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: box }}>
            <T size={18} lh={23} w="900" color={boxInk} maxFontSizeMultiplier={1.1}>
              {letter}
            </T>
          </View>
          <Rich text={text} size={text.length > 60 ? 16 : 18} lh={text.length > 60 ? 21 : 23} w="800" color={ink} style={{ flex: 1 }} />
          {count !== undefined ? (
            <Animated.View entering={ZoomIn.duration(250)} style={{ height: 28, paddingHorizontal: 11, borderRadius: 14, justifyContent: 'center', backgroundColor: mark === 'right' ? 'rgba(255,255,255,0.92)' : mark === 'wrong' ? '#ffffff' : s.track }}>
              <T size={14} lh={18} w="900" color={mark === 'right' ? '#0d5a33' : mark === 'wrong' ? '#8f1130' : p.sub} maxFontSizeMultiplier={1.1}>
                {mark === 'right' ? t('qr.nOfTotal', { n: count, total }) : count}
              </T>
            </Animated.View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** A small round-shouldered row of buzzers. Who has answered shows; what they answered never does until the reveal. */
function BuzzerRow({ seats, size, revealed }: { seats: Seat[]; size: StageSize; revealed: boolean }) {
  const t = useT();
  const me = Math.min(2, Math.floor(seats.length / 2));
  const [you, ...others] = seats[0]?.player.you ? seats : [undefined, ...seats];
  const row = you ? [...others.slice(0, me), you, ...others.slice(me)] : others.filter((x): x is Seat => !!x);
  return row.map((seat, i) => {
    if (!seat) return null;
    const { player } = seat;
    const right = revealed && player.streak > 0;
    return <Stand key={player.pid} avatar={player.avatar} name={player.you ? t('qr.you') : player.name} paint={seat.paint} faded={player.left || !player.here} on={revealed ? right : player.answered} mood={revealed ? (right ? 'joy' : 'sad') : null} x={size.x(195 + (i - (row.length - 1) / 2) * 63.6)} y={size.y(220)} s={0.55 * size.k} />;
  });
}

/**
 * One question, from the moment it opens to its answer: the same stands on the stage, the question in a frame of bulbs, the
 * answers, and then what it earned. `saved`: a wrong pick goes to Fix my mistakes.
 */
export function QuestionPage({ view, state, onLeave, saved }: { view: QuizRoomView; state: RoomState; onLeave: () => void; saved: boolean }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const calm = useReducedMotion();
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const size = useStageSize(262);
  const [card, setCard] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState(0);
  const { room, question, you } = state;
  const reveal = room.status === 'results' ? state.reveal : null;
  const watcher = you?.role === 'spectator';
  const next = room.status === 'next' || !question?.options;
  const locked = room.status === 'locked' || room.status === 'results';
  const ends = question?.endsAt ? Date.parse(question.endsAt) : room.phaseEndsAt ? Date.parse(room.phaseEndsAt) : view.nowMs;
  const left = locked || next ? 0 : Math.max(0, ends - view.nowMs);
  const seconds = Math.min(room.timePerQuestion, Math.ceil(left / 1000));
  const chosen = question?.yourChoice ?? view.sending;
  const seats = frontRow(state.players, room.mode === 'teams');
  const total = reveal ? reveal.distribution.reduce((a, b) => a + b, 0) : 0;
  const number = question ? t('qr.questionOf', { n: question.index + 1, total: question.total }) : t('qr.getReady');

  const markOf = (i: number): Mark => {
    if (reveal) return i === reveal.correct ? 'right' : i === reveal.you?.choice && !watcher ? 'wrong' : 'other';
    if (watcher) return 'idle';
    if (chosen !== null && chosen !== undefined) return i === chosen ? 'mine' : 'faded';
    return 'idle';
  };

  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <Stage size={size} floor={56} beams={false} sides={false}>
          <BuzzerRow seats={seats} size={size} revealed={!!reveal} />
        </Stage>
        <View style={{ flexGrow: 1, marginTop: -12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: s.page, paddingBottom: (reveal ? sheet : bottom) + 20 }}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 14 }}>
            <View onLayout={(e) => setCard({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ marginTop: -24 * size.k, minHeight: 142 * size.k, padding: 14, borderRadius: 22, backgroundColor: PLATE }}>
              <View style={{ flex: 1, borderRadius: 12, padding: 14, gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card }}>
                {next ? (
                  <Says size={24} title={number} sub={t('qr.getReady')} />
                ) : (
                  <>
                    <Rich text={question.prompt ?? ''} size={(question.prompt?.length ?? 0) > 130 ? 17 : 20} lh={(question.prompt?.length ?? 0) > 130 ? 23 : 26} w="900" center accessibilityRole="header" />
                    {question.media ? <Image source={{ uri: question.media.url }} accessibilityLabel={question.media.alt} contentFit="contain" style={{ width: '100%', height: 170, borderRadius: 10 }} /> : null}
                  </>
                )}
              </View>
              {card.w ? <BulbFrame w={card.w} h={card.h} done={!!reveal} lit={next ? BULBS : Math.ceil((BULBS * left) / (room.timePerQuestion * 1000))} /> : null}
            </View>
            {next ? null : (
              <>
                <View accessibilityRole="radiogroup" accessibilityLabel={t('qr.answers')} style={{ marginTop: 16, gap: 8 }}>
                  {question.options!.map((o, i) => (
                    <Answer key={i} letter={LETTERS[i]} text={o} mark={markOf(i)} disabled={locked || watcher || (chosen !== null && chosen !== undefined)} count={reveal ? (reveal.distribution[i] ?? 0) : undefined} total={total} tall={size.k < 0.92 ? 56 : 64} onPress={() => void view.actions.answer(i)} />
                  ))}
                </View>
                {reveal ? null : (
                  <View style={{ marginTop: 14 }}>
                    {watcher ? (
                      <>
                        <Says size={16} title={t('qr.watchHint')} />
                        <View style={{ height: 12 }} />
                        <Reactions watcher onReact={(kind) => void view.actions.react(kind)} />
                      </>
                    ) : locked ? (
                      <Says size={18} title={t('qr.answersLocked')} />
                    ) : chosen !== null && chosen !== undefined ? (
                      <Says size={18} title={t('qr.answerIn')} sub={question.eligible ? t('qr.answeredOf', { n: question.answered ?? 0, total: question.eligible }) : null} />
                    ) : (
                      <T size={16} lh={22} w="800" center color={p.sub}>
                        {t('qr.tapOnce')}
                      </T>
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </ScrollView>
      <StageHeader title={next ? undefined : number} backIcon="close" backLabel={t('qr.leaveQuiz')} onBack={onLeave} right={next ? undefined : <GoldClock seconds={seconds} beat={chosen === null || chosen === undefined} label={locked ? t('qr.timeIsUp') : t('qr.secondsLeft', { s: seconds })} />} />
      {reveal ? (
        <Animated.View entering={calm ? undefined : SlideInDown.duration(420)} onLayout={(e) => setSheet(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: height * 0.46, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, boxShadow: `0 -4px 0 0 ${s.lip}` }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: Math.max(20, bottom + 6) }} style={{ flexGrow: 0 }}>
            <Outcome state={state} watcher={watcher} saved={saved} />
          </ScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What the question earned, and why the answer is the answer. */
function Outcome({ state, watcher, saved }: { state: RoomState; watcher: boolean; saved: boolean }) {
  const t = useT();
  const reveal = state.reveal!;
  const y = watcher ? null : reveal.you;
  const answer = t('qr.rightAnswerIs', { letter: LETTERS[reveal.correct], text: state.question?.options?.[reveal.correct] ?? '' });
  const parts = y?.correct ? [t('qr.part.right', { n: y.points - y.speedBonus - y.streakBonus }), y.speedBonus > 0 ? t('qr.part.speed', { n: y.speedBonus }) : null, y.streakBonus > 0 ? t('qr.part.streak', { n: y.streakBonus, s: y.streak }) : null] : [];
  const [title, sub] = !y ? [t('qr.didYouGuess'), answer] : y.correct ? [t('qr.plusPoints', { n: y.points }), parts.filter(Boolean).join(', ')] : y.choice === null ? [t('qr.timeRanOut'), answer] : [t('qr.notQuite'), saved ? t('qr.savedMistake') : answer];
  return (
    <View accessibilityLiveRegion="assertive">
      <Row gap={12}>
        {y ? <ArtIcon name={y.correct ? 'ui-star' : y.choice === null ? 'ui-clock' : 'mistakes'} size={48} /> : null}
        <View style={{ flex: 1 }}>
          <T size={21} lh={27} w="900" accessibilityRole="header">
            {title}
          </T>
          <T size={14} lh={19} w="800" color={kp().sub}>
            {sub}
          </T>
        </View>
      </Row>
      {reveal.explanation ? <Rich text={reveal.explanation} size={15} lh={21} w="700" style={{ marginTop: 9 }} /> : null}
    </View>
  );
}
