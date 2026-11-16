import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, LayoutAnimation, Pressable, ScrollView, Text as RNText, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { CodeText, grammarOf } from '@/components/code/CodeText';
import { Btn, Col, Foot, IconBtn, K, KCard, KPill, LinkBtn, Ms, Note, Pop, Row, Sect, T, kp } from '@/components/kit';
import { EmptyState } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { canArrange, correctCount, emptySlots, hintFor, isCorrect, isFull, makePuzzle, misplaced, place, remaining, take, type Hint, type PuzzleLine, type Slots } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, findChallenge, LANGUAGE_NAME, type Challenge } from '@/studytools/code/challenges';
import { recordLab, useLabStore } from '@/studytools/game/store';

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
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: kp().bg }}>
        <EmptyState
          icon="flag"
          title="Puzzle not found"
          body="It may have been removed. Pick one from the list."
          action={<Btn sm tone="soft" label="See the puzzles" onPress={() => router.replace('/study-tools/code-arrange')} />}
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
      playSound('complete');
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
    playSound('wrong');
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

  const p = kp();
  const placed = slots.filter((x) => x !== null).length;
  const lineBox = (edge: string) => ({ minHeight: 48, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: edge, backgroundColor: K.ink, boxShadow: '0 4px 0 0 #000', marginBottom: 4 });
  const badge = (n: number, dark: boolean) => (
    <View style={{ width: 24, height: 24, borderRadius: 8, backgroundColor: dark ? 'rgba(255,255,255,0.16)' : p.track, alignItems: 'center', justifyContent: 'center' }}>
      <RNText maxFontSizeMultiplier={1} style={{ fontFamily: MONO, fontSize: 12, fontWeight: '900', color: dark ? '#fff' : p.sub }}>
        {n}
      </RNText>
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 }}>
        <IconBtn icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/study-tools/code-arrange'))} />
        <Col f1>
          <T k="h3" numberOfLines={1} accessibilityRole="header">
            {challenge.title}
          </T>
          <T k="tag" color={p.sub} numberOfLines={1}>
            Arrange the lines
          </T>
        </Col>
        {arranged[challenge.id] !== undefined || done ? <Ms name="check_circle" fill color={p.mintInk} /> : null}
        <KPill upper tone="blue" label={LANGUAGE_NAME[challenge.language]} style={{ marginRight: 10, marginLeft: 6 }} />
      </View>

      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 16 }}>
        <KCard style={{ gap: 6 }}>
          <T k="tag" color={p.primary}>
            The task
          </T>
          <T k="blg" w="700">
            {challenge.brief}
          </T>
          <T k="sm" color={p.sub}>
            The lines are mixed up. Tap them in the order the program runs. No typing.
          </T>
        </KCard>

        {hint && !finished ? (
          <Note icon="lightbulb" iconColor={p.goldInk} style={{ backgroundColor: p.goldBg }}>
            {hint.kind === 'take' ? `Line ${hint.slot + 1} is in the wrong place. Tap it to take it back.` : `The highlighted line goes in line ${hint.slot + 1}.`}
          </Note>
        ) : null}

        <Col gap={8}>
          <Sect
            title="Your Answer"
            right={
              <T k="tag" color={complete ? p.primary : p.sub}>
                {placed} of {slots.length} placed
              </T>
            }
          />
          {puzzle.fixed.map((line, i) => (
            <View key={`fixed-${i}`} style={[lineBox(K.ink), { opacity: 0.6, boxShadow: undefined, marginBottom: 0 }]}>
              <Ms name="lock" size={18} color="#9a9cb5" />
              <View style={{ flex: 1 }}>
                <CodeText code={line} grammar={grammar} />
              </View>
            </View>
          ))}
          {slots.map((line, i) => {
            const bad = wrong.includes(i);
            const hinted = hintSlot === i;
            const aimed = target === i && line === null;
            if (line) {
              const ok = finished || (wrong.length > 0 && !bad);
              return (
                <Pressable key={`slot-${i}`} accessibilityRole="button" accessibilityLabel={`Line ${i + 1}: ${line.text.trim()}.${finished ? '' : ' Tap to take it back'}${bad ? ' In the wrong place.' : ''}`} disabled={finished} onPress={() => takeBack(i)} style={lineBox(hinted ? K.gold : bad ? K.rose : ok ? K.mint : K.ink)}>
                  {badge(i + 1, true)}
                  <View style={{ flex: 1 }}>
                    <CodeText code={line.text} grammar={grammar} />
                  </View>
                  <Ms name={bad ? 'cancel' : ok ? 'check_circle' : 'close'} size={20} color={bad ? '#ff8fa3' : ok ? '#6ee7b7' : '#9a9cb5'} />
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
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderStyle: aimed || hinted ? 'solid' : 'dashed', borderColor: hinted ? K.gold : aimed ? K.blue : p.line, backgroundColor: aimed ? p.tint : 'transparent' }}
              >
                {badge(i + 1, false)}
                <T k="sm" color={aimed ? p.onTint : p.mute}>
                  {aimed ? 'The next line you tap goes here' : 'Tap a line below'}
                </T>
              </Pressable>
            );
          })}
        </Col>

        {pool.length > 0 && !finished ? (
          <Col gap={8}>
            <Sect
              title="The Lines"
              right={
                <T k="tag" color={p.sub}>
                  {target !== null ? `Tap to place in line ${target + 1}` : 'Tap to place'}
                </T>
              }
            />
            {pool.map((piece) => (
              <Pressable key={piece.id} accessibilityRole="button" accessibilityLabel={`Add: ${piece.text.trim()}`} onPress={() => put(piece)} style={lineBox(hintPiece === piece.id ? K.gold : K.ink)}>
                <Ms name="drag_indicator" size={20} color="#9a9cb5" />
                <View style={{ flex: 1 }}>
                  <CodeText code={piece.text} grammar={grammar} />
                </View>
                <Ms name="north" size={20} color="#9a9cb5" />
              </Pressable>
            ))}
          </Col>
        ) : null}

        {done ? (
          <Pop>
            <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
              <Row gap={12} accessibilityRole="alert">
                <Image source={images.celebrate} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Ollie cheering" />
                <Col gap={2} f1>
                  <T k="h3">In order!</T>
                  <T k="sm" color={p.sub}>
                    {misses === 0 ? 'First time, with every line where it belongs.' : `Every line is where it belongs, after ${misses} ${misses === 1 ? 'try' : 'tries'}.`}
                  </T>
                </Col>
                {gain > 0 ? <KPill xp label={`+${gain} XP`} /> : null}
              </Row>
            </KCard>
          </Pop>
        ) : null}

        {wrong.length > 0 && !finished ? (
          <KCard tight bg={p.roseBg} borderColor={K.rose} lipColor={K.roseEdge} style={{ gap: 8 }}>
            <Row gap={10} top accessibilityRole="alert">
              <Ms name="cancel" fill color={p.roseInk} />
              <Col gap={2} f1>
                <T k="b" w="800">
                  Not quite — you’ve got this!
                </T>
                <T k="sm" color={p.sub}>
                  {rightNow} of {puzzle.lines.length} lines are in the right place. The lines marked with a cross are in the wrong place. Tap one to take it out.
                </T>
              </Col>
            </Row>
            {misses >= MISSES_FOR_SHOW ? <LinkBtn label="Show me the order" onPress={show} /> : null}
          </KCard>
        ) : null}

        {outcome === 'shown' ? <Note icon="visibility">Here is the order. Read it from the top and say what each line does, then try the next one.</Note> : null}
      </ScrollView>

      <Foot style={{ paddingBottom: insets.bottom + 8 }}>
        {finished ? (
          <Btn label={next ? 'Next puzzle' : 'All puzzles'} onPress={() => (next ? router.replace({ pathname: '/study-tools/code-arrange-play', params: { id: next.id } }) : router.replace('/study-tools/code-arrange'))} />
        ) : (
          <Row gap={8}>
            <FootTool icon="undo" label="Undo the last line" onPress={undo} enabled={history.length > 0} />
            <FootTool icon="restart_alt" label="Start over" onPress={reset} enabled={history.length > 0} />
            <FootTool icon="lightbulb" label="Hint" onPress={showHint} gold />
            <Btn flex tone={complete ? 'mint' : 'off'} label="Check the order" disabled={!complete} onPress={check} />
          </Row>
        )}
      </Foot>
    </View>
  );
}

/** A small square button beside "Check the order". */
function FootTool({ icon, label, onPress, enabled = true, gold = false }: { icon: string; label: string; onPress: () => void; enabled?: boolean; gold?: boolean }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={onPress} style={{ width: 48, height: 56, marginBottom: 5, borderRadius: 16, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.4, backgroundColor: gold ? p.goldBg : p.card, borderWidth: 1.5, borderColor: gold ? K.gold : p.line }}>
      <Ms name={icon} fill={gold} size={22} color={gold ? p.goldInk : p.text} />
    </Pressable>
  );
}
