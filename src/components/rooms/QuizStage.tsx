import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Rise, usePop } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { movement, type Award, type Team } from '@/rooms/quiz/rules';
import type { Player, Reveal, Standing } from '@/rooms/quiz/types';
import { colors, game, isDark } from '@/theme';

import { FlagPill, OllieLine } from './RoomUi';

/** The light tint behind a right answer (the yellow `secondary-fixed` is for XP, not for "correct"). */
const rightTint = () => (isDark() ? '#10281a' : '#eafaf1');
const rightInk = () => (isDark() ? '#86efac' : '#15803d');

/** The pieces of a quiz battle on screen: countdown, question, answers, reveal, leaderboard and podium. */

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** 3, 2, 1, GO: from the server's countdown end, so every phone shows the same number. */
export function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const t = useT();
  // The countdown lasts 4 s: 3, 2, 1, then GO for the last second.
  const label = secondsLeft >= 2 ? String(Math.min(3, secondsLeft - 1)) : t('qr.go');
  return (
    <View className="flex-1 items-center justify-center gap-space-md py-space-xl" accessibilityLiveRegion="assertive" accessibilityLabel={label}>
      <Text variant="label-md" weight="900" className="uppercase tracking-widest text-on-surface-variant">
        {t('qr.getReady')}
      </Text>
      <PopIn key={label}>
        <View className="h-40 w-40 items-center justify-center rounded-full" style={{ backgroundColor: colors['primary-container'], boxShadow: `0 6px 0 0 ${game['blue-edge']}` }}>
          <Text weight="900" style={{ fontSize: 64, lineHeight: 72, color: colors['on-primary'] }} maxFontSizeMultiplier={1.1}>
            {label}
          </Text>
        </View>
      </PopIn>
    </View>
  );
}

/** Question n of N, time left, score, rank and streak. */
export function QuizTopBar({ index, total, score, rank, streak }: { index: number; total: number; score: number; rank: number | null; streak: number }) {
  const t = useT();
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Text variant="body-md" weight="900" className="flex-1" accessibilityRole="header">
        {t('qr.questionOf', { n: index + 1, total })}
      </Text>
      <Chip icon="star" text={String(score)} bg={game.yellow} fg={game.ink} label={t('qr.scoreA11y', { n: score })} />
      {rank ? <Chip icon="trophy" text={`#${rank}`} bg={colors['tertiary-fixed']} fg={colors['on-tertiary-fixed']} label={t('qr.rankA11y', { n: rank })} /> : null}
      {streak >= 2 ? <Chip icon="local_fire_department" text={String(streak)} bg={colors['surface-container']} fg={colors['on-surface']} label={t('qr.streakA11y', { n: streak })} /> : null}
    </View>
  );
}

function Chip({ icon, text, bg, fg, label }: { icon: string; text: string; bg: string; fg: string; label: string }) {
  return (
    <View accessible accessibilityLabel={label} className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
      <Icon name={icon} size={16} color={fg} />
      <Text variant="label-md" weight="900" style={{ color: fg }}>
        {text}
      </Text>
    </View>
  );
}

/** Time left, as a bar that drains and a number; amber in the last five seconds (no flashing). */
export function TimerBar({ secondsLeft, totalSec, answered, eligible }: { secondsLeft: number; totalSec: number; answered?: number; eligible?: number }) {
  const t = useT();
  const calm = useReducedMotion();
  const fraction = totalSec > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSec)) : 0;
  const width = useSharedValue(fraction);
  useEffect(() => {
    width.value = calm ? fraction : withTiming(fraction, { duration: 250 });
  }, [fraction, calm, width]);
  const bar = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  const urgent = secondsLeft <= 5;
  return (
    <View className="gap-1" accessible accessibilityRole="timer" accessibilityLabel={t('qr.secondsLeft', { s: secondsLeft })}>
      <View className="h-3 overflow-hidden rounded-full" style={{ backgroundColor: colors['surface-container-high'] }}>
        <Animated.View style={[{ height: 12, borderRadius: 6, backgroundColor: urgent ? game.orange : colors['primary-container'] }, bar]} />
      </View>
      <View className="flex-row justify-between">
        <Text variant="label-md" weight="800" className="text-on-surface-variant">
          {eligible ? t('qr.answeredOf', { n: answered ?? 0, total: eligible }) : ''}
        </Text>
        <Text variant="label-md" weight="900" style={{ color: urgent ? game['orange-edge'] : colors.primary }}>
          {t('qr.secondsShort', { s: secondsLeft })}
        </Text>
      </View>
    </View>
  );
}

export type OptionState = 'idle' | 'chosen' | 'faded' | 'correct' | 'wrong';

/** One answer: a large tile with its letter, 60 pt tall at least. */
export function AnswerOption({ letter, text, state, disabled, onPress }: { letter: string; text: string; state: OptionState; disabled: boolean; onPress: () => void }) {
  const t = useT();
  const pop = usePop(state === 'correct' || state === 'chosen' ? state : null, 1.03);
  const border = state === 'correct' ? game['mint-edge'] : state === 'wrong' ? game['rose-edge'] : state === 'chosen' ? colors['primary-container'] : colors['outline-variant'];
  const bg = state === 'correct' ? rightTint() : state === 'chosen' ? colors['primary-fixed'] : colors['surface-container-lowest'];
  const status = state === 'correct' ? t('qr.correctAnswer') : state === 'wrong' ? t('qr.yourAnswerWrong') : state === 'chosen' ? t('qr.yourAnswer') : '';
  return (
    <Animated.View style={pop}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: state === 'chosen', disabled }}
        accessibilityLabel={`${t('qr.answerA11y', { letter, text })}${status ? `, ${status}` : ''}`}
        disabled={disabled}
        onPress={onPress}
        className="min-h-[60px] flex-row items-center gap-space-sm rounded-2xl px-space-sm py-2"
        style={{ backgroundColor: bg, borderWidth: 2, borderColor: border, boxShadow: `0 4px 0 0 ${border}`, opacity: state === 'faded' ? 0.55 : 1 }}
      >
        <View className="h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: state === 'chosen' ? colors['primary-container'] : colors['surface-container'] }}>
          <Text variant="body-md" weight="900" style={{ color: state === 'chosen' ? colors['on-primary'] : colors['on-surface'] }}>
            {letter}
          </Text>
        </View>
        <Text variant="body-lg" weight="800" className="min-w-0 flex-1">
          {text}
        </Text>
        {state === 'correct' ? <Icon name="check_circle" size={24} color={game['mint-edge']} /> : null}
        {state === 'wrong' ? <Icon name="cancel" size={24} color={game['rose-edge']} /> : null}
        {state === 'chosen' ? <Icon name="lock" size={22} color={colors.primary} /> : null}
      </Pressable>
    </Animated.View>
  );
}

export function AnswerList({ options, stateOf, disabled, onPick }: { options: string[]; stateOf: (i: number) => OptionState; disabled: boolean; onPick: (i: number) => void }) {
  const t = useT();
  return (
    <View className="gap-2.5" accessibilityRole="radiogroup" accessibilityLabel={t('qr.answers')}>
      {options.map((o, i) => (
        <AnswerOption key={i} letter={LETTERS[i]} text={o} state={stateOf(i)} disabled={disabled} onPress={() => onPick(i)} />
      ))}
    </View>
  );
}

/** "Answer submitted": locked in, not yet marked. */
export function SubmittedBanner({ spectator }: { spectator?: boolean }) {
  const t = useT();
  return (
    <Rise>
      <View accessibilityRole="alert" className="flex-row items-center gap-space-sm rounded-3xl px-space-md py-3" style={{ backgroundColor: colors.hero, boxShadow: `0 4px 0 0 ${colors['hero-edge']}` }}>
        <Icon name={spectator ? 'visibility' : 'task_alt'} size={28} color={game.yellow} />
        <View className="min-w-0 flex-1">
          <Text variant="body-lg" weight="900" style={{ color: colors['on-primary'] }}>
            {spectator ? t('qr.watching') : t('qr.submitted')}
          </Text>
          <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.88)' }}>
            {t('qr.submittedBody')}
          </Text>
        </View>
      </View>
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

/** The reveal: the right answer, why, and what this answer earned. */
export function RevealCard({ reveal, options, spectator }: { reveal: Reveal; options: string[]; spectator: boolean }) {
  const t = useT();
  const y = reveal.you;
  const right = !!y?.correct;
  const ollie = ollieFor(t, reveal, spectator);
  return (
    <View className="gap-space-sm">
      <Rise>
        <View
          className="gap-space-sm rounded-3xl p-space-md"
          style={{ backgroundColor: right ? rightTint() : colors['surface-container-lowest'], borderWidth: 2, borderColor: right ? game['mint-edge'] : colors['outline-variant'] }}
        >
          <View className="flex-row items-center gap-space-sm">
            <Icon name={right ? 'check_circle' : 'lightbulb'} size={30} color={right ? game['mint-edge'] : colors.primary} />
            <View className="min-w-0 flex-1">
              <Text variant="label-md" weight="900" className="uppercase tracking-wider" style={{ color: right ? rightInk() : colors['on-surface-variant'] }}>
                {spectator || !y ? t('qr.correctAnswer') : y.choice === null ? t('qr.notAnswered') : right ? t('qr.youGotIt') : t('qr.notQuite')}
              </Text>
              <Text variant="headline-sm" weight="900">
                {LETTERS[reveal.correct]} · {options[reveal.correct] ?? ''}
              </Text>
            </View>
          </View>
          {y && !spectator ? (
            <View className="flex-row gap-2">
              <Points value={right ? 100 : 0} label={t('qr.points')} />
              <Points value={y.speedBonus} label={t('qr.speed')} />
              <Points value={y.streakBonus} label={y.streak >= 2 ? t('qr.inARow', { n: y.streak }) : t('qr.streak')} />
            </View>
          ) : null}
          {reveal.explanation ? (
            <Text variant="body-md" className="text-on-surface">
              {reveal.explanation}
            </Text>
          ) : null}
        </View>
      </Rise>
      <Rise delay={120}>
        <OllieLine text={ollie.text} tone={ollie.tone} pose={ollie.pose} />
      </Rise>
      <Rise delay={190}>
        <Distribution counts={reveal.distribution} correct={reveal.correct} />
      </Rise>
    </View>
  );
}

function Points({ value, label }: { value: number; label: string }) {
  return (
    <View className="flex-1 items-center rounded-2xl bg-surface-container-lowest px-1 py-2" accessible accessibilityLabel={`+${value} ${label}`}>
      <Text variant="stats-counter">+{value}</Text>
      <Text variant="label-md" className="text-center text-on-surface-variant" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** How the room answered, shown only after the reveal. */
export function Distribution({ counts, correct }: { counts: number[]; correct: number }) {
  const t = useT();
  const max = Math.max(1, ...counts);
  return (
    <View className="gap-1.5">
      <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
        {t('qr.howRoomAnswered')}
      </Text>
      {counts.map((n, i) => (
        <View key={i} className="flex-row items-center gap-2" accessible accessibilityLabel={t('qr.distA11y', { letter: LETTERS[i], n })}>
          <Text variant="label-md" weight="900" style={{ width: 18 }}>
            {LETTERS[i]}
          </Text>
          <View className="h-2.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: colors['surface-container-high'] }}>
            <View style={{ width: `${(n / max) * 100}%`, height: 10, borderRadius: 5, backgroundColor: i === correct ? game['mint-edge'] : colors.outline }} />
          </View>
          <Text variant="label-md" weight="800" style={{ width: 22, textAlign: 'right' }}>
            {n}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The live leaderboard: rows slide into their new places, with how far each moved. */
export function Leaderboard({ players, max = 8 }: { players: Player[]; max?: number }) {
  const t = useT();
  const ranked = players.filter((p) => p.role !== 'spectator' && p.rank !== null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.score - a.score);
  const you = ranked.find((p) => p.you);
  const shown = ranked.slice(0, max);
  if (you && !shown.includes(you)) shown.push(you);
  if (!shown.length) return null;
  return (
    <View className="gap-2" accessibilityRole="list" accessibilityLabel={t('qr.leaderboard')}>
      <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
        {t('qr.leaderboard')}
      </Text>
      {shown.map((p) => (
        <Animated.View key={p.pid} layout={LinearTransition.duration(380)}>
          <LeaderRow player={p} />
        </Animated.View>
      ))}
    </View>
  );
}

function LeaderRow({ player: p }: { player: Player }) {
  const t = useT();
  const move = movement(p.prevRank, p.rank);
  const steps = p.prevRank && p.rank ? Math.abs(p.prevRank - p.rank) : 0;
  const moveText = move === 'up' ? t('qr.movedUp', { n: steps }) : move === 'down' ? t('qr.movedDown', { n: steps }) : '';
  const medal = p.rank === 1 ? game['yellow-edge'] : p.rank === 2 ? colors.outline : p.rank === 3 ? game['orange-edge'] : colors['on-surface-variant'];
  return (
    <View
      accessible
      accessibilityLabel={`${t('qr.rankA11y', { n: p.rank ?? 0 })}, ${p.you ? t('qr.you') : p.name}, ${p.score}${moveText ? `, ${moveText}` : ''}${p.left ? `, ${t('qr.left')}` : ''}`}
      className="min-h-[56px] flex-row items-center gap-space-sm rounded-2xl px-3 py-2"
      style={{ backgroundColor: p.you ? colors['primary-fixed'] : colors['surface-container-lowest'], borderWidth: p.you ? 2 : 1, borderColor: p.you ? colors['primary-container'] : colors['outline-variant'], opacity: p.left ? 0.6 : 1 }}
    >
      <Text variant="headline-sm" weight="900" style={{ width: 28, color: medal }}>
        {p.rank}
      </Text>
      <StudentAvatar id={p.avatar} size={36} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text variant="body-md" weight="900" numberOfLines={1} className="shrink">
            {p.you ? t('qr.you') : p.name}
          </Text>
          {p.team ? <TeamDot team={p.team} /> : null}
        </View>
        {moveText ? (
          <View className="flex-row items-center gap-0.5">
            <Icon name={move === 'up' ? 'arrow_upward' : 'arrow_downward'} size={15} color={move === 'up' ? game['mint-edge'] : colors.error} />
            <Text variant="label-md" weight="900" style={{ color: move === 'up' ? rightInk() : colors.error }}>
              {moveText}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="stats-counter">{p.score}</Text>
    </View>
  );
}

export function TeamDot({ team }: { team: Team }) {
  const t = useT();
  return (
    <View accessible accessibilityLabel={team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')} className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: team === 'red' ? game.rose : game.blue }} />
  );
}

/** Red against blue: both scores, and who is ahead. */
export function TeamScores({ teams, winner }: { teams: Record<Team, { score: number; players: number }>; winner?: Team | null }) {
  const t = useT();
  return (
    <View className="flex-row items-stretch gap-2">
      {(['red', 'blue'] as const).map((team) => (
        <View
          key={team}
          accessible
          accessibilityLabel={`${team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}: ${teams[team].score}${winner === team ? `, ${t('qr.winner')}` : ''}`}
          className="flex-1 items-center gap-0.5 rounded-2xl p-space-sm"
          style={{ backgroundColor: team === 'red' ? '#ffe4ea' : colors['primary-fixed'], borderWidth: winner === team ? 2 : 0, borderColor: team === 'red' ? game['rose-edge'] : game['blue-edge'] }}
        >
          <Text variant="label-md" weight="900" style={{ color: team === 'red' ? '#9f1239' : colors['on-primary-fixed'] }}>
            {team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}
          </Text>
          <Text variant="stats-counter" style={{ color: team === 'red' ? '#9f1239' : colors['on-primary-fixed'] }}>
            {teams[team].score}
          </Text>
          {winner === team ? <Icon name="crown" size={18} color={game['yellow-edge']} /> : null}
        </View>
      ))}
    </View>
  );
}

/** The podium: second, first, third. */
export function Podium({ standings, language }: { standings: Standing[]; language: string }) {
  const t = useT();
  const at = (rank: number) => standings.find((s) => s.rank === rank) ?? null;
  const first = at(1);
  const second = standings.find((s) => s !== first && s.rank <= 2) ?? at(2);
  const third = standings.find((s) => s !== first && s !== second && s.rank <= 3) ?? null;
  const slot = (s: Standing | null, place: 1 | 2 | 3, height: number, fill: string, ink: string, delay: number) => (
    <View className="flex-1 items-center gap-1" style={{ minWidth: 0 }}>
      {s ? (
        <PopIn delay={delay}>
          <View className="items-center gap-1">
            {place === 1 ? <Icon name="crown" size={26} color={game.yellow} /> : null}
            <StudentAvatar id={s.avatar} size={place === 1 ? 60 : 50} ring={s.you} />
            <Text variant="label-md" weight="900" numberOfLines={1} style={{ color: colors['on-primary'] }}>
              {s.you ? t('qr.you') : s.name}
            </Text>
            <Text variant="label-md" weight="800" style={{ color: 'rgba(255,255,255,0.88)' }}>
              {s.score}
            </Text>
            {s.country ? <FlagPill code={s.country} language={language} /> : null}
          </View>
        </PopIn>
      ) : null}
      {/* No block for a place nobody took (a game of two has no third). */}
      {s ? (
        <View className="w-full items-center rounded-t-2xl pt-1" style={{ height, backgroundColor: fill }}>
          <Text weight="900" style={{ fontSize: 28, lineHeight: 34, color: ink }} maxFontSizeMultiplier={1.1}>
            {place}
          </Text>
        </View>
      ) : null}
    </View>
  );
  return (
    <View className="flex-row items-end gap-2 px-1" accessible accessibilityLabel={t('qr.podiumA11y', { first: first?.name ?? '-', second: second?.name ?? '-', third: third?.name ?? '-' })}>
      {slot(second, 2, 86, '#d6d6e6', '#191930', 150)}
      {slot(first, 1, 116, game.yellow, game.ink, 0)}
      {slot(third, 3, 64, '#f0b27a', '#3d1d00', 300)}
    </View>
  );
}

const AWARD_ICON: Record<Award, string> = { speed_demon: 'bolt', brain_master: 'psychology', unstoppable: 'local_fire_department', sharp_shooter: 'target' };

export function AwardChips({ awards }: { awards: Award[] }) {
  const t = useT();
  if (!awards.length) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {awards.map((a) => (
        <View key={a} accessible accessibilityLabel={`${t(`qr.award.${a}` as StringKey)}: ${t(`qr.awardWhy.${a}` as StringKey)}`} className="flex-row items-center gap-1.5 rounded-full px-3 py-2" style={{ backgroundColor: colors['tertiary-fixed'] }}>
          <Icon name={AWARD_ICON[a]} size={18} color={colors.tertiary} />
          <Text variant="label-md" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
            {t(`qr.award.${a}` as StringKey)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function StatBox({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 items-center rounded-2xl bg-surface-container-lowest px-1 py-2.5" accessible accessibilityLabel={`${value} ${label}`} style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <Text variant="stats-counter" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="label-md" className="text-center text-on-surface-variant" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Seconds with one decimal ("7.4 s"). */
export const secondsText = (ms: number) => `${(Math.round(ms / 100) / 10).toFixed(1)} s`;

