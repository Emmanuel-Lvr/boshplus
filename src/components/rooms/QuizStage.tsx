import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Ans, Col, Ico, K, KCard, KPill, List, Ms, Note, Pop, Pulse, Rise, Row, RowI, Sect, T, kp, tint, type AnsState, type Tone } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { movement, type Award, type Team } from '@/rooms/quiz/rules';
import type { Player, Reveal, Standing } from '@/rooms/quiz/types';

/** The pieces of a quiz battle on screen: countdown, question, answers, reveal, leaderboard and podium. */

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** 3, 2, 1, GO: from the server's countdown end, so every phone shows the same number. */
export function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const t = useT();
  // The countdown lasts 4 s: 3, 2, 1, then GO for the last second.
  const label = secondsLeft >= 2 ? String(Math.min(3, secondsLeft - 1)) : t('qr.go');
  return (
    <Col gap={16} center style={{ alignItems: 'center', paddingVertical: 48 }} accessibilityLiveRegion="assertive" accessibilityLabel={label}>
      <T k="tag" color={kp().sub}>
        {t('qr.getReady')}
      </T>
      <Pop key={label}>
        <View style={{ width: 160, height: 160, borderRadius: 80, alignItems: 'center', justifyContent: 'center', backgroundColor: K.blue, boxShadow: `0 6px 0 0 ${K.blueEdge}` }}>
          <T k="hero" size={64} lh={72} color="#fff" maxFontSizeMultiplier={1.1}>
            {label}
          </T>
        </View>
      </Pop>
    </Col>
  );
}

/** Score, rank and streak: three pills across the top of a question. */
export function QuizTopBar({ score, rank, players, streak }: { index?: number; total?: number; score: number; rank: number | null; players?: number; streak: number }) {
  const t = useT();
  const full = { flex: 1, justifyContent: 'center' } as const;
  return (
    <Row gap={8}>
      <KPill lg tone="gold" icon="star" label={String(score)} style={full} accessibilityLabel={t('qr.scoreA11y', { n: score })} />
      <KPill lg tone="blue" icon="trophy" label={rank ? (players ? t('qr.rankOf', { n: rank, total: players }) : `#${rank}`) : '–'} style={full} accessibilityLabel={rank ? t('qr.rankA11y', { n: rank }) : undefined} />
      <KPill lg tone="orange" icon="local_fire_department" label={String(streak)} style={full} accessibilityLabel={t('qr.streakA11y', { n: streak })} />
    </Row>
  );
}

/** Time left, as a bar that drains and a number (no flashing). */
export function TimerBar({ secondsLeft, totalSec, answered, eligible, over }: { secondsLeft: number; totalSec: number; answered?: number; eligible?: number; over?: boolean }) {
  const t = useT();
  const p = kp();
  const calm = useReducedMotion();
  const fraction = over ? 0 : totalSec > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSec)) : 0;
  const width = useSharedValue(fraction);
  useEffect(() => {
    width.value = calm ? fraction : withTiming(fraction, { duration: 250 });
  }, [fraction, calm, width]);
  const bar = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <Col gap={6} accessible accessibilityRole="timer" accessibilityLabel={over ? t('qr.timeIsUp') : t('qr.secondsLeft', { s: secondsLeft })}>
      <View style={{ height: 14, borderRadius: 999, overflow: 'hidden', backgroundColor: p.track }}>
        <Animated.View style={[{ height: 14, borderRadius: 999, backgroundColor: K.orange }, bar]} />
      </View>
      <Row between>
        <T k="tag" color={p.sub}>
          {eligible ? t('qr.answeredOf', { n: answered ?? 0, total: eligible }) : ''}
        </T>
        <T k="lbl" color={p.orangeInk}>
          {over ? t('qr.timeIsUp') : t('qr.secondsShort', { s: secondsLeft })}
        </T>
      </Row>
    </Col>
  );
}

/** The question itself: what it is about, then the words. */
export function QuestionCard({ kicker, prompt, media }: { kicker: string; prompt: string; media?: { url: string; alt: string } | null }) {
  const p = kp();
  return (
    <KCard style={{ gap: 6 }}>
      <T k="tag" color={p.primary}>
        {kicker}
      </T>
      <T k="h2" accessibilityRole="header">
        {prompt}
      </T>
      {media ? <Image source={{ uri: media.url }} accessibilityLabel={media.alt} contentFit="contain" style={{ width: '100%', height: 180, borderRadius: 12 }} /> : null}
    </KCard>
  );
}

export type OptionState = 'idle' | 'chosen' | 'faded' | 'correct' | 'wrong';

const ANS_STATE: Record<OptionState, AnsState> = { idle: 'idle', faded: 'idle', chosen: 'on', correct: 'ok', wrong: 'no' };

/** One answer: a large tile with its letter. After the reveal it also shows how many players chose it. */
export function AnswerOption({ letter, text, state, disabled, onPress, count }: { letter: string; text: string; state: OptionState; disabled: boolean; onPress: () => void; count?: number }) {
  const t = useT();
  const p = kp();
  const status = state === 'correct' ? t('qr.correctAnswer') : state === 'wrong' ? t('qr.yourAnswerWrong') : state === 'chosen' ? t('qr.yourAnswer') : '';
  return (
    <Ans
      k={letter}
      label={text}
      state={ANS_STATE[state]}
      disabled={disabled}
      onPress={onPress}
      accessibilityLabel={`${t('qr.answerA11y', { letter, text })}${status ? `, ${status}` : ''}${count !== undefined ? `, ${t('qr.choseA11y', { n: count })}` : ''}`}
      right={
        count !== undefined || state === 'correct' || state === 'wrong' ? (
          <Row gap={8}>
            {count !== undefined ? (
              <View style={{ minWidth: 28, height: 28, paddingHorizontal: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.08)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                <Ms name="group" size={14} color={p.text} />
                <T k="lbl" size={12} w="900">
                  {count}
                </T>
              </View>
            ) : null}
            {state === 'correct' ? <Ms name="check_circle" fill color={p.mintInk} /> : null}
            {state === 'wrong' ? <Ms name="cancel" fill color={p.roseInk} /> : null}
          </Row>
        ) : undefined
      }
    />
  );
}

export function AnswerList({ options, stateOf, disabled, onPick, counts }: { options: string[]; stateOf: (i: number) => OptionState; disabled: boolean; onPick: (i: number) => void; counts?: number[] }) {
  const t = useT();
  return (
    <Col gap={6} accessibilityRole="radiogroup" accessibilityLabel={t('qr.answers')}>
      {options.map((o, i) => (
        <AnswerOption key={i} letter={LETTERS[i]} text={o} state={stateOf(i)} disabled={disabled} onPress={() => onPick(i)} count={counts ? (counts[i] ?? 0) : undefined} />
      ))}
    </Col>
  );
}

/** Shown before answering: speed counts, and one tap is final. */
export function FasterNote() {
  const t = useT();
  return <Note icon="bolt">{t('qr.fasterNote')}</Note>;
}

/** "Answer submitted": locked in, not yet marked. */
export function SubmittedBanner({ spectator }: { spectator?: boolean }) {
  const t = useT();
  return (
    <Rise>
      <KCard tight>
        <Row gap={12} accessibilityRole="alert">
          <View>
            <Pulse size={44} />
            <Ico round icon={spectator ? 'visibility' : 'hourglass_top'} tone="blue" />
          </View>
          <Col f1>
            <T k="b" w="800">
              {spectator ? t('qr.watching') : t('qr.submitted')}
            </T>
            <T k="sm" color={kp().sub}>
              {t('qr.submittedBody')}
            </T>
          </Col>
        </Row>
      </KCard>
    </Rise>
  );
}

/** What Professor Ollie says after a question: short and kind, never in the way. */
export function ollieFor(t: ReturnType<typeof useT>, reveal: Reveal, spectator: boolean): { text: string; tone: 'good' | 'oops' | 'calm'; pose: keyof typeof images } {
  const y = reveal.you;
  if (spectator || !y) return { text: t('qr.ollie.watch'), tone: 'calm', pose: 'tutorAvatar' };
  if (y.choice === null) return { text: t('qr.ollie.missed'), tone: 'calm', pose: 'tutorAvatar' };
  if (!y.correct) return { text: t('qr.ollie.wrong'), tone: 'oops', pose: 'tutorAvatar' };
  if (y.streak >= 5) return { text: t('qr.ollie.streak5', { n: y.streak }), tone: 'good', pose: 'tutorAvatar' };
  if (y.streak >= 3) return { text: t('qr.ollie.streak3', { n: y.streak }), tone: 'good', pose: 'tutorAvatar' };
  if (y.speedBonus >= 35) return { text: t('qr.ollie.fast'), tone: 'good', pose: 'tutorAvatar' };
  return { text: t('qr.ollie.right'), tone: 'good', pose: 'tutorAvatar' };
}

/** The reveal: gold when the answer was right (with what it earned), violet with the explanation when it was not. */
export function RevealCard({ reveal, options, spectator, nextIn }: { reveal: Reveal; options: string[]; spectator: boolean; nextIn?: number }) {
  const t = useT();
  const p = kp();
  const y = reveal.you;
  const right = !!y?.correct && !spectator;
  const ollie = ollieFor(t, reveal, spectator);
  const chose = reveal.distribution[reveal.correct] ?? 0;
  const total = reveal.distribution.reduce((a, b) => a + b, 0);
  const next =
    nextIn !== undefined ? (
      <T k="tag" color={p.sub}>
        {t('qr.nextIn', { s: nextIn })}
      </T>
    ) : null;
  if (right && y) {
    return (
      <Pop>
        <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800" style={{ gap: 8 }}>
          <Row gap={12} accessibilityRole="alert">
            <Image source={images.celebrate} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="h3">{t('qr.youGotIt')}</T>
              <T k="sm" color={p.sub}>
                {t('qr.choseRight', { n: chose, total, letter: LETTERS[reveal.correct] })}
              </T>
            </Col>
            <KPill xp label={`+${y.points}`} />
          </Row>
          <Row gap={6} wrap>
            <KPill upper tone="gold" label={t('qr.pointsUp', { n: Math.max(0, y.points - y.speedBonus - y.streakBonus) })} />
            {y.speedBonus > 0 ? <KPill upper tone="blue" label={t('qr.speedUp', { n: y.speedBonus })} /> : null}
            {y.streakBonus > 0 ? <KPill upper tone="orange" label={t('qr.streakUp', { n: y.streakBonus })} /> : null}
          </Row>
          {reveal.explanation ? (
            <T k="sm" color={p.sub}>
              {reveal.explanation}
            </T>
          ) : null}
          {next}
        </KCard>
      </Pop>
    );
  }
  return (
    <Rise>
      <KCard tight borderColor={K.violet} lipColor={K.violet} style={{ gap: 8 }}>
        <Row gap={12} top accessibilityRole="alert">
          <Image source={images.oops} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          <Col f1>
            <T k="b" w="800">
              {spectator || !y ? `${t('qr.correctAnswer')}: ${LETTERS[reveal.correct]} · ${options[reveal.correct] ?? ''}` : y.choice === null ? t('qr.notAnswered') : ollie.text}
            </T>
            <T k="sm" color={p.sub}>
              {reveal.explanation || `${t('qr.correctAnswer')}: ${LETTERS[reveal.correct]} · ${options[reveal.correct] ?? ''}`}
            </T>
          </Col>
        </Row>
        {next}
      </KCard>
    </Rise>
  );
}

/** How the room answered, shown only after the reveal. */
export function Distribution({ counts, correct }: { counts: number[]; correct: number }) {
  const t = useT();
  const p = kp();
  const max = Math.max(1, ...counts);
  return (
    <Col gap={6}>
      <T k="tag" color={p.sub}>
        {t('qr.howRoomAnswered')}
      </T>
      {counts.map((n, i) => (
        <Row key={i} gap={8} accessible accessibilityLabel={t('qr.distA11y', { letter: LETTERS[i], n })}>
          <T k="lbl" style={{ width: 18 }}>
            {LETTERS[i]}
          </T>
          <View style={{ flex: 1, height: 10, borderRadius: 999, overflow: 'hidden', backgroundColor: p.track }}>
            <View style={{ width: `${(n / max) * 100}%`, height: 10, borderRadius: 999, backgroundColor: i === correct ? K.mint : p.mute }} />
          </View>
          <T k="lbl" style={{ width: 22, textAlign: 'right' }}>
            {n}
          </T>
        </Row>
      ))}
    </Col>
  );
}

/** The live leaderboard: rows slide into their new places, with how far each moved. */
export function Leaderboard({ players, max = 8 }: { players: Player[]; max?: number }) {
  const t = useT();
  const ranked = players.filter((x) => x.role !== 'spectator' && x.rank !== null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.score - a.score);
  const you = ranked.find((x) => x.you);
  const shown = ranked.slice(0, max);
  if (you && !shown.includes(you)) shown.push(you);
  if (!shown.length) return null;
  return (
    <Col gap={8} accessibilityRole="list" accessibilityLabel={t('qr.leaderboard')}>
      <Sect title={t('qr.leaderboard')} />
      <List>
        {shown.map((x, i) => (
          <Animated.View key={x.pid} layout={LinearTransition.duration(380)}>
            <LeaderRow player={x} last={i === shown.length - 1} />
          </Animated.View>
        ))}
      </List>
    </Col>
  );
}

function LeaderRow({ player: x, last }: { player: Player; last: boolean }) {
  const t = useT();
  const p = kp();
  const move = movement(x.prevRank, x.rank);
  const steps = x.prevRank && x.rank ? Math.abs(x.prevRank - x.rank) : 0;
  const moveText = move === 'up' ? t('qr.movedUp', { n: steps }) : move === 'down' ? t('qr.movedDown', { n: steps }) : '';
  return (
    <RowI last={last} bg={x.you ? p.tint : undefined} minHeight={56} style={{ opacity: x.left ? 0.6 : 1 }} accessibilityLabel={`${t('qr.rankA11y', { n: x.rank ?? 0 })}, ${x.you ? t('qr.you') : x.name}, ${x.score}${moveText ? `, ${moveText}` : ''}${x.left ? `, ${t('qr.left')}` : ''}`}>
      <T k="lbl" color={p.sub} style={{ width: 20 }}>
        {x.rank}
      </T>
      <StudentAvatar id={x.avatar} size={32} />
      <Col f1>
        <Row gap={6}>
          <T k="b" w="800" numberOfLines={1} style={{ flexShrink: 1 }}>
            {x.you ? t('qr.you') : x.name}
          </T>
          {x.team ? <TeamDot team={x.team} /> : null}
        </Row>
        {moveText ? (
          <Row gap={2}>
            <Ms name={move === 'up' ? 'arrow_upward' : 'arrow_downward'} size={14} color={move === 'up' ? p.mintInk : p.roseInk} />
            <T k="tag" color={move === 'up' ? p.mintInk : p.roseInk}>
              {moveText}
            </T>
          </Row>
        ) : null}
      </Col>
      <T k="lbl">{t('qr.ptsN', { n: x.score })}</T>
    </RowI>
  );
}

export function TeamDot({ team }: { team: Team }) {
  const t = useT();
  return <View accessible accessibilityLabel={team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: team === 'red' ? K.rose : K.blue }} />;
}

/** Red against blue: both scores, and who is ahead. */
export function TeamScores({ teams, winner }: { teams: Record<Team, { score: number; players: number }>; winner?: Team | null }) {
  const t = useT();
  return (
    <Row gap={8} style={{ alignItems: 'stretch' }}>
      {(['red', 'blue'] as const).map((team) => {
        const c = tint(team === 'red' ? 'rose' : 'blue');
        return (
          <View key={team} accessible accessibilityLabel={`${team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}: ${teams[team].score}${winner === team ? `, ${t('qr.winner')}` : ''}`} style={{ flex: 1, alignItems: 'center', gap: 2, borderRadius: 16, padding: 12, backgroundColor: c.bg, borderWidth: winner === team ? 2 : 0, borderColor: team === 'red' ? K.rose : K.blue }}>
            <T k="tag" color={c.fg}>
              {team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}
            </T>
            <T k="num" color={c.fg}>
              {teams[team].score}
            </T>
            {winner === team ? <Ms name="crown" fill size={18} color={K.gold} /> : null}
          </View>
        );
      })}
    </Row>
  );
}

/** The podium: second, first, third. */
export function Podium({ standings }: { standings: Standing[]; language?: string }) {
  const t = useT();
  const at = (rank: number) => standings.find((x) => x.rank === rank) ?? null;
  const first = at(1);
  const second = standings.find((x) => x !== first && x.rank <= 2) ?? at(2);
  const third = standings.find((x) => x !== first && x !== second && x.rank <= 3) ?? null;
  const slot = (x: Standing | null, place: 1 | 2 | 3, height: number, fillColour: string, delay: number) => (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 4 }}>
      {x ? (
        <>
          <Pop delay={delay} style={{ alignItems: 'center', gap: 4 }}>
            {place === 1 ? <Ms name="crown" fill color={K.gold} /> : null}
            {x.you ? (
              <View style={{ padding: 2, borderWidth: 3, borderColor: K.blue, borderRadius: 999 }}>
                <StudentAvatar id={x.avatar} size={place === 1 ? 58 : 38} />
              </View>
            ) : (
              <StudentAvatar id={x.avatar} size={place === 1 ? 64 : 44} />
            )}
          </Pop>
          <T k="lbl" size={13} lh={16} color="#fff" numberOfLines={1}>
            {x.you ? t('qr.you') : x.name}
          </T>
          <T k="tag" size={11} lh={14} color="#c9ceff" style={{ textTransform: 'none', letterSpacing: 0 }}>
            {t('qr.ptsN', { n: x.score })}
          </T>
          {/* No block for a place nobody took (a game of two has no third). */}
          <View style={{ width: '100%', height, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: fillColour, alignItems: 'center', justifyContent: 'center' }}>
            <T k="h2" color="#fff" maxFontSizeMultiplier={1.1}>
              {place}
            </T>
          </View>
        </>
      ) : null}
    </View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('qr.podiumA11y', { first: first?.name ?? '-', second: second?.name ?? '-', third: third?.name ?? '-' })} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {slot(second, 2, 72, '#8E99C7', 80)}
      {slot(first, 1, 104, '#E0A800', 0)}
      {slot(third, 3, 52, '#C77B3B', 160)}
    </View>
  );
}

const AWARD_LOOK: Record<Award, { icon: string; tone: Tone }> = { speed_demon: { icon: 'bolt', tone: 'gold' }, brain_master: { icon: 'psychology', tone: 'violet' }, unstoppable: { icon: 'local_fire_department', tone: 'orange' }, sharp_shooter: { icon: 'target', tone: 'mint' } };

export function AwardChips({ awards }: { awards: Award[] }) {
  const t = useT();
  if (!awards.length) return null;
  return (
    <Row gap={6} wrap>
      {awards.map((a) => (
        <KPill key={a} lg tone={AWARD_LOOK[a].tone} icon={AWARD_LOOK[a].icon} label={t(`qr.award.${a}` as StringKey)} accessibilityLabel={`${t(`qr.award.${a}` as StringKey)}: ${t(`qr.awardWhy.${a}` as StringKey)}`} />
      ))}
    </Row>
  );
}

export function StatBox({ value, label, tone = 'grey' }: { value: string; label: string; tone?: Tone }) {
  const c = tint(tone);
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, backgroundColor: c.bg }}>
      <T k="num" color={c.fg} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T k="tag" color={c.fg} center numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </T>
    </View>
  );
}

/** Seconds with one decimal ("7.4 s"). */
export const secondsText = (ms: number) => `${(Math.round(ms / 100) / 10).toFixed(1)} s`;
