import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, LayoutAnimation, Pressable, ScrollView, Text as RNText, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { CodeText, grammarOf } from '@/components/code/CodeText';
import { LanguageLogo } from '@/components/code/parts';
import { EmptyState } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { canArrange, correctCount, emptySlots, hintFor, isCorrect, isFull, makePuzzle, misplaced, place, remaining, take, type Hint, type PuzzleLine, type Slots } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, findChallenge, LANGUAGE_NAME, type Challenge } from '@/studytools/code/challenges';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { colors } from '@/theme';

const GOOD = '#16a34a';
const GOOD_BG = 'rgba(34,197,94,0.14)';
const BAD = '#ff5a6e';
const LINE_BG = 'rgba(148,163,184,0.12)';
/** Misses before "Show me the order" is offered. */
const MISSES_FOR_SHOW = 2;

/** The route: finds the puzzle, or says it is gone. */
export default function ArrangePlayRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const generated = useChallengeStore((s) => s.generated);
  const challenge = findChallenge(id, generated);
  if (!challenge || !canArrange(challenge)) {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="flag"
          title="Puzzle not found"
          body="It may have been removed. Pick one from the list."
          action={<TactileButton label="See the puzzles" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code-arrange')} />}
        />
      </View>
    );
  }
  return <ArrangeScreen key={challenge.id} challenge={challenge} />;
}

function ArrangeScreen({ challenge }: { challenge: Challenge }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const puzzle = useMemo(() => makePuzzle(challenge), [challenge])!;
  const grammar = grammarOf(challenge.language);

  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);

  const [slots, setSlots] = useState<Slots>(() => emptySlots(puzzle));
  /** The empty slot the student chose to fill next (null: the first empty one). */
  const [target, setTarget] = useState<number | null>(null);
  /** The order lines were placed in, so Undo takes back the latest one. */
  const [history, setHistory] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const [hint, setHint] = useState<Hint | null>(null);
  const [outcome, setOutcome] = useState<'none' | 'done' | 'shown'>('none');
  const [gain, setGain] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);

  const pool = remaining(slots, puzzle);
  const complete = isFull(slots);
  const done = outcome === 'done';
  const finished = outcome !== 'none';
  const rightNow = correctCount(slots, puzzle);

  // The next puzzle: the next one of the same language that has not been put in order yet.
  const next = useMemo(() => {
    const list = [...generated, ...CHALLENGES].filter((c) => canArrange(c) && c.language === challenge.language);
    const at = list.findIndex((c) => c.id === challenge.id);
    return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((c) => arranged[c.id] === undefined && c.id !== challenge.id);
  }, [arranged, challenge, generated]);

  const ease = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  const clearFeedback = () => {
    setWrong([]);
    setHint(null);
  };

  const put = (piece: PuzzleLine) => {
    if (finished) return;
    const at = target !== null && slots[target] === null ? target : slots.indexOf(null);
    if (at === -1) return;
    haptic.select();
    ease();
    clearFeedback();
    setSlots((s) => place(s, piece, at));
    setHistory((h) => [...h, at]);
    setTarget(null);
  };

  const takeBack = (index: number) => {
    if (finished) return;
    haptic.select();
    ease();
    clearFeedback();
    setSlots((s) => take(s, index));
    setHistory((h) => h.filter((i) => i !== index));
    // Lines go into the topmost empty slot, wherever the holes are, unless the student taps a hole to choose one.
    setTarget(null);
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (finished || last === undefined) return;
    ease();
    clearFeedback();
    setSlots((s) => take(s, last));
    setHistory((h) => h.slice(0, -1));
    setTarget(null);
  };

  const reset = () => {
    if (finished) return;
    ease();
    clearFeedback();
    setSlots(emptySlots(puzzle));
    setHistory([]);
    setTarget(null);
  };

  const check = () => {
    if (!complete || finished) return;
    if (isCorrect(slots, puzzle)) {
      haptic.success();
      ease();
      clearFeedback();
      setOutcome('done');
      if (useChallengeStore.getState().recordArranged(challenge.id)) {
        const before = useLabStore.getState().lastGain?.id;
        recordLab('arrange', challenge.id);
        const after = useLabStore.getState().lastGain;
        setGain(after && after.id !== before ? after.xp : 0);
      }
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 200);
      return;
    }
    haptic.error();
    ease();
    setHint(null);
    setWrong(misplaced(slots, puzzle));
    setMisses((m) => m + 1);
    scroller.current?.scrollTo({ y: 0, animated: true });
  };

  const showHint = () => {
    if (finished) return;
    haptic.tap();
    ease();
    setWrong([]);
    setHint(hintFor(slots, puzzle));
    scroller.current?.scrollTo({ y: 0, animated: true });
  };

  const show = () =>
    Alert.alert('Show the order?', 'The lines are put in order for you. This one will not count.', [
      { text: 'Not yet', style: 'cancel' },
      {
        text: 'Show me',
        onPress: () => {
          ease();
          clearFeedback();
          setSlots(puzzle.lines);
          setOutcome('shown');
        },
      },
    ]);

  const hintPiece = hint?.kind === 'place' ? hint.piece.id : null;
  const hintSlot = hint?.slot ?? null;

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-space-xs px-2" style={{ height: 56 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/study-tools/code-arrange'))}
          className="h-11 w-11 items-center justify-center rounded-xl"
          style={{ backgroundColor: colors['surface-container'] }}
        >
          <Icon name="arrow_back_ios_new" size={20} color={colors['on-surface']} />
        </Pressable>
        <LanguageLogo language={challenge.language} size={34} />
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            Arrange the lines · {LANGUAGE_NAME[challenge.language]}
          </Text>
          <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header">
            {challenge.title}
          </Text>
        </View>
        {arranged[challenge.id] !== undefined || done ? <Icon name="check_circle" size={26} color={GOOD} /> : null}
      </View>

      <ScrollView ref={scroller} className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
        <View className="gap-1 rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            The task
          </Text>
          <Text variant="body-md" weight="700">
            {challenge.brief}
          </Text>
        </View>

        {/* What the check found */}
        {hint && !finished ? (
          <View className="flex-row items-center gap-2 rounded-2xl p-space-md" style={{ backgroundColor: '#fef3c7' }}>
            <Icon name="lightbulb" size={22} color="#b45309" />
            <Text variant="body-sm" weight="700" className="flex-1" style={{ color: '#78350f' }}>
              {hint.kind === 'take' ? `Line ${hint.slot + 1} is in the wrong place. Tap it to take it back.` : `The highlighted line goes in line ${hint.slot + 1}.`}
            </Text>
          </View>
        ) : null}

        {wrong.length > 0 && !finished ? (
          <View className="gap-1 rounded-3xl p-space-md" style={{ backgroundColor: colors['error-container'] }}>
            <Text variant="headline-sm" weight="900" style={{ color: colors['on-error-container'] }}>
              {rightNow} of {puzzle.lines.length} lines are in the right place
            </Text>
            <Text variant="body-sm" style={{ color: colors['on-error-container'] }}>
              The red lines need to move. Tap one to take it back, then add the line that belongs there. Think about what has to happen first.
            </Text>
            {misses >= MISSES_FOR_SHOW ? (
              <Pressable accessibilityRole="button" onPress={show} className="min-h-[40px] justify-center">
                <Text variant="label-lg" weight="800" style={{ color: colors['on-error-container'] }}>
                  Show me the order
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Your answer: one slot for each line */}
        <View className="gap-1.5">
          <View className="flex-row items-center justify-between">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Your answer
            </Text>
            <Text variant="label-md" weight="800" style={{ color: complete ? colors.primary : colors['on-surface-variant'] }}>
              {slots.filter((s) => s !== null).length} of {slots.length} placed
            </Text>
          </View>
          <View style={{ backgroundColor: '#11131c', borderRadius: 16, padding: 8, gap: 4 }}>
            {puzzle.fixed.map((line, i) => (
              <View key={`fixed-${i}`} style={{ flexDirection: 'row', gap: 10, opacity: 0.55, minHeight: 28, alignItems: 'center' }}>
                <RNText style={{ width: 22 }} />
                <CodeText code={line} grammar={grammar} />
              </View>
            ))}
            {slots.map((line, i) => {
              const bad = wrong.includes(i);
              const hinted = hintSlot === i;
              const aimed = target === i && line === null;
              if (line) {
                return (
                  <Pressable
                    key={`slot-${i}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Line ${i + 1}: ${line.text.trim()}.${finished ? '' : ' Tap to take it back'}`}
                    disabled={finished}
                    onPress={() => takeBack(i)}
                    style={{
                      flexDirection: 'row',
                      gap: 10,
                      minHeight: 36,
                      alignItems: 'center',
                      borderRadius: 8,
                      paddingHorizontal: 4,
                      borderWidth: hinted ? 2 : 0,
                      borderColor: '#fcd34d',
                      backgroundColor: bad ? 'rgba(255,90,110,0.22)' : finished ? GOOD_BG : LINE_BG,
                    }}
                  >
                    <RNText style={{ width: 22, textAlign: 'right', color: '#566074', fontFamily: MONO, fontSize: 13 }}>{i + 1}</RNText>
                    <View style={{ flex: 1 }}>
                      <CodeText code={line.text} grammar={grammar} />
                    </View>
                    {bad ? <Icon name="cancel" size={18} color={BAD} /> : finished ? <Icon name="check" size={18} color="#4ade80" /> : null}
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={`slot-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Empty line ${i + 1}${aimed ? ', next to fill' : '. Tap to fill this one next'}`}
                  onPress={() => {
                    haptic.select();
                    setTarget(i === target ? null : i);
                  }}
                  style={{ flexDirection: 'row', gap: 10, minHeight: 36, alignItems: 'center', borderRadius: 8, paddingHorizontal: 4, borderWidth: aimed || hinted ? 2 : 1, borderStyle: aimed || hinted ? 'solid' : 'dashed', borderColor: hinted ? '#fcd34d' : aimed ? '#7b93ff' : '#334155' }}
                >
                  <RNText style={{ width: 22, textAlign: 'right', color: aimed ? '#7b93ff' : '#566074', fontFamily: MONO, fontSize: 13 }}>{i + 1}</RNText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* The lines still to place */}
        {pool.length > 0 && !finished ? (
          <View className="gap-1.5">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Lines to place · tap one to add it{target !== null ? ` to line ${target + 1}` : ''}
            </Text>
            <View style={{ gap: 6 }}>
              {pool.map((piece) => {
                const hinted = hintPiece === piece.id;
                return (
                  <Pressable
                    key={piece.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Add: ${piece.text.trim()}`}
                    onPress={() => put(piece)}
                    className="rounded-2xl"
                    style={{
                      minHeight: 42,
                      justifyContent: 'center',
                      paddingHorizontal: 12,
                      paddingVertical: 4,
                      backgroundColor: '#11131c',
                      borderWidth: hinted ? 2 : 0,
                      borderColor: '#fcd34d',
                      boxShadow: `0 3px 0 0 ${hinted ? '#f59e0b' : '#0b0d16'}`,
                    }}
                  >
                    <CodeText code={piece.text} grammar={grammar} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {done ? (
          <View className="gap-2">
            <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: GOOD_BG }}>
              <Image source={images.celebrate} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityLabel="Ollie cheering" />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text variant="headline-sm" weight="900" style={{ color: GOOD }}>
                  In order!
                </Text>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {misses === 0 ? 'First time, with every line where it belongs.' : `Every line is where it belongs, after ${misses} ${misses === 1 ? 'try' : 'tries'}.`}
                  {gain > 0 ? ` +${gain} XP.` : ''}
                </Text>
              </View>
            </View>
            {next ? <TactileButton label={`Next: ${next.title}`} tone="primary" size="md" leadingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/study-tools/code-arrange-play', params: { id: next.id } })} /> : null}
            <TactileButton label="All puzzles" tone="soft" size="md" onPress={() => router.replace('/study-tools/code-arrange')} />
          </View>
        ) : null}

        {outcome === 'shown' ? (
          <View className="gap-2">
            <Text variant="body-sm" className="text-on-surface-variant">
              That is the order. Read it from the top and say what each line does, then try the next one.
            </Text>
            <TactileButton label="All puzzles" tone="soft" size="md" onPress={() => router.replace('/study-tools/code-arrange')} />
          </View>
        ) : null}
      </ScrollView>

      {!finished ? (
        <View className="flex-row items-center gap-space-sm px-gutter pt-2 pb-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undo the last line"
            accessibilityState={{ disabled: history.length === 0 }}
            onPress={undo}
            className="items-center justify-center rounded-2xl"
            style={{ width: 48, height: 52, opacity: history.length === 0 ? 0.4 : 1, backgroundColor: colors['surface-container'] }}
          >
            <Icon name="undo" size={22} color={colors['on-surface']} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start over"
            accessibilityState={{ disabled: history.length === 0 }}
            onPress={reset}
            className="items-center justify-center rounded-2xl"
            style={{ width: 48, height: 52, opacity: history.length === 0 ? 0.4 : 1, backgroundColor: colors['surface-container'] }}
          >
            <Icon name="restart_alt" size={22} color={colors['on-surface']} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hint"
            onPress={showHint}
            className="items-center justify-center rounded-2xl"
            style={{ width: 48, height: 52, backgroundColor: '#fef3c7' }}
          >
            <Icon name="lightbulb" size={22} color="#b45309" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <TactileButton label="Check the order" tone="success" size="lg" leadingIcon="task_alt" labelWeight="900" disabled={!complete} onPress={check} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
