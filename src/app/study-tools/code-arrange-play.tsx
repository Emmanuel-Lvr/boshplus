import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, View, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { EDITOR_BG } from '@/components/code/CodeEditor';
import { Btn, KPill, Ms, Row, T, kp } from '@/components/kit';
import { RoundBtn } from '@/components/kit/SoftParts';
import { Brief } from '@/components/tools/code/Brief';
import { codeRows, CodeLine } from '@/components/tools/code/CodeCard';
import { SoftBtn } from '@/components/tools/code/parts';
import { OllieSays, Quiet, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { PopIn, Reveal, useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent, playSound } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { canArrange, correctCount, emptySlots, hintFor, isCorrect, isFull, makePuzzle, misplaced, place, take, type Hint, type PuzzleLine, type Slots } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { challengesFor, findChallenge, type Challenge } from '@/studytools/code/challenges';
import { grammarFor, type Grammar } from '@/studytools/code/languages';
import { mainFile } from '@/studytools/code/start';
import { challengeIn } from '@/studytools/code/words';
import { recordLab, useLabStore } from '@/studytools/game/store';

/** Misses before "Show me the order" is offered. */
const MISSES_FOR_SHOW = 2;
/** A line of code, and from one place to the next. */
const LINE = 48;
const STEP = 54;
const EDGES = ['#b9a0ff', '#ffb25e', '#22d3ee', '#ff8fb0', '#4ade80'];

/** The route: finds the puzzle, or says it is gone. */
export default function ArrangePlayRoute() {
  const router = useRouter();
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const generated = useChallengeStore((s) => s.generated);
  const found = findChallenge(id, generated);
  const challenge = useMemo(() => (found && canArrange(found) ? challengeIn(found, lang) : undefined), [found, lang]);
  if (!challenge) {
    return (
      <ToolPage title={t('tl.code.ar.gone')} fallback="/study-tools/code-arrange" footer={<Btn tone="gold" label={t('tl.code.ar.toAll')} onPress={() => router.replace('/study-tools/code-arrange')} />}>
        <View style={{ marginTop: 30 }}>
          <OllieSays picture={images.thinking} text={t('tl.code.ar.goneBody')} />
        </View>
      </ToolPage>
    );
  }
  return <Player key={challenge.id} challenge={challenge} />;
}

/** One line of the program. It slides between the tray and its place, and settles like a block when it lands. */
function Strip({ piece, grammar, y, placed, label, bad, gold, shine, disabled, onPress }: { piece: PuzzleLine; grammar: Grammar; y: number; placed: boolean; label: string; bad: boolean; gold: boolean; /** When the light passes over it, in ms; null before the puzzle is done. */ shine: number | null; disabled: boolean; onPress: () => void }) {
  const calm = useReducedMotion();
  const top = useSharedValue(y);
  const press = useSharedValue(0);
  const light = useSharedValue(0);
  const shake = useShake(bad);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (calm) {
      top.value = y;
      return;
    }
    top.value = withTiming(y, { duration: 380, easing: Easing.bezier(0.3, 1.2, 0.5, 1) });
    if (placed) press.value = withDelay(300, withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 140 })));
  }, [calm, placed, press, top, y]);
  useEffect(() => {
    if (shine !== null && !calm) light.value = withDelay(shine, withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 180 })));
  }, [calm, light, shine]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: top.value }, { scaleX: 1 + press.value * 0.03 }, { scaleY: 1 - press.value * 0.1 }] }));
  const glow = useAnimatedStyle(() => ({ opacity: light.value }));
  const row = useMemo(() => codeRows(piece.text, grammar)[0], [grammar, piece.text]);
  return (
    <Animated.View style={[{ position: 'absolute', left: 34, right: 0, top: 0 }, move]}>
      <Animated.View style={shake}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}>
          {({ pressed }) => (
            <View style={{ height: LINE, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', paddingLeft: 16, paddingRight: bad ? 38 : 10, opacity: pressed ? 0.8 : 1, backgroundColor: EDITOR_BG, borderWidth: bad || gold ? 2.5 : 0, borderColor: bad ? '#FF4D6D' : '#FFC93C', borderBottomWidth: 4, borderBottomColor: bad ? '#FF4D6D' : gold ? '#FFC93C' : '#4b46a0' }}>
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: EDGES[piece.id % EDGES.length] }} />
              <CodeLine row={row} size={14.5} height={LINE - 8} fit />
              {bad ? (
                <View style={{ position: 'absolute', right: 9 }}>
                  <Ms name="cancel" fill size={22} color="#ff8fa3" />
                </View>
              ) : null}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,201,60,.6)' }, glow]} />
            </View>
          )}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function Player({ challenge }: { challenge: Challenge }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const c = toolInk();
  const puzzle = useMemo(() => makePuzzle(challenge), [challenge])!;
  const grammar = grammarFor(challenge.language, mainFile(challenge.language));
  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);

  const [slots, setSlots] = useState<Slots>(() => emptySlots(puzzle));
  /** The empty place the student chose to fill next (null: the first empty one). */
  const [target, setTarget] = useState<number | null>(null);
  /** The order lines were placed in, so Undo takes back the latest one. */
  const [history, setHistory] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const [hint, setHint] = useState<Hint | null>(null);
  const [outcome, setOutcome] = useState<'none' | 'done' | 'shown'>('none');
  const [gain, setGain] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const finished = outcome !== 'none';

  // The next one of the same language that has not been put in order yet.
  const next = useMemo(() => {
    const list = challengesFor(challenge.language, generated).filter(canArrange);
    const at = list.findIndex((x) => x.id === challenge.id);
    return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((x) => arranged[x.id] === undefined);
  }, [arranged, challenge, generated]);

  const clear = () => {
    setWrong([]);
    setHint(null);
  };

  const check = (full: Slots) => {
    if (isCorrect(full, puzzle)) {
      haptic.success();
      playSound('complete');
      setOutcome('done');
      if (useChallengeStore.getState().recordArranged(challenge.id)) {
        const before = useLabStore.getState().lastGain?.id;
        recordLab('arrange', challenge.id);
        const after = useLabStore.getState().lastGain;
        setGain(after && after.id !== before ? after.xp : 0);
      }
      return;
    }
    haptic.error();
    playSound('wrong');
    setWrong(misplaced(full, puzzle));
    setMisses((m) => m + 1);
  };

  const put = (piece: PuzzleLine) => {
    const at = target !== null && slots[target] === null ? target : slots.indexOf(null);
    if (finished || at === -1) return;
    haptic.select();
    playEvent('chip.on');
    clear();
    const after = place(slots, piece, at);
    setSlots(after);
    setHistory((h) => [...h, at]);
    setTarget(null);
    // The last line answers the puzzle: there is nothing left to decide, so nobody has to ask for a check.
    if (isFull(after)) check(after);
  };

  const takeBack = (index: number) => {
    if (finished) return;
    haptic.select();
    playEvent('chip.off');
    setHint(null);
    setWrong((w) => w.filter((i) => i !== index));
    setSlots((s) => take(s, index));
    setHistory((h) => h.filter((i) => i !== index));
    // Lines go into the topmost empty place, unless the student taps a place to choose one.
    setTarget(null);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (last !== undefined) takeBack(last);
  };
  const startOver = () => {
    clear();
    setSlots(emptySlots(puzzle));
    setHistory([]);
    setTarget(null);
    setOutcome('none');
    haptic.tap();
  };
  const showHint = () => {
    setWrong([]);
    setHint(hintFor(slots, puzzle));
  };
  const show = () =>
    Alert.alert(t('tl.code.ar.showAsk'), t('tl.code.ar.showBody'), [
      { text: t('tl.code.ar.notYet'), style: 'cancel' },
      {
        text: t('tl.code.ar.showYes'),
        onPress: () => {
          clear();
          setSlots(puzzle.lines);
          setOutcome('shown');
        },
      },
    ]);

  const n = puzzle.lines.length;
  const words = n * STEP + 10;
  const tray = words + 36;
  const aim = target !== null && slots[target] === null ? target : slots.indexOf(null);
  const full = isFull(slots);
  const note = hint ? (hint.kind === 'take' ? t('tl.code.ar.hintTake', { n: hint.slot + 1 }) : t('tl.code.ar.hintPlace', { n: hint.slot + 1 })) : wrong.length > 0 ? t('tl.code.ar.wrong', { n: correctCount(slots, puzzle), total: n }) : null;
  return (
    <ToolPage
      title={t('tl.code.ts.arrange')}
      fallback="/study-tools/code-challenges"
      scrollRef={scroller}
      right={<RoundBtn icon="restart_alt" label={t('tl.code.ar.over')} onPress={startOver} />}
      footer={
        finished ? (
          <Btn tone="gold" label={t(next ? 'tl.code.ar.next' : 'tl.code.ar.all')} onPress={() => (next ? router.replace({ pathname: '/study-tools/code-arrange-play', params: { id: next.id } }) : router.replace('/study-tools/code-arrange'))} />
        ) : (
          <Row gap={12}>
            <SoftBtn icon="undo" label={t('tl.code.ar.undo')} disabled={history.length === 0} onPress={undo} />
            <SoftBtn icon="lightbulb" label={t('tl.code.ar.hint')} onPress={showHint} />
          </Row>
        )
      }
    >
      <Brief text={challenge.brief} />

      {puzzle.fixed.length > 0 ? (
        <View style={{ marginTop: 14, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 16, backgroundColor: EDITOR_BG, opacity: 0.75 }}>
          {puzzle.fixed.map((line, i) => (
            <CodeLine key={i} row={codeRows(line, grammar)[0]} size={14} height={26} fit />
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: 16, height: finished || full ? undefined : tray + n * STEP, minHeight: finished || full ? words : undefined }}>
        {slots.map((line, i) => {
          const aimed = aim === i && !finished;
          return (
            <Pressable
              key={i}
              accessible={line === null}
              importantForAccessibility={line === null ? 'yes' : 'no-hide-descendants'}
              accessibilityElementsHidden={line !== null}
              accessibilityRole="button"
              accessibilityLabel={t(aimed ? 'tl.code.ar.emptyAim' : 'tl.code.ar.empty', { n: i + 1 })}
              disabled={line !== null || finished}
              onPress={() => {
                haptic.select();
                setTarget(i);
              }}
              style={{ position: 'absolute', left: 0, right: 0, top: i * STEP, height: LINE }}
            >
              <View style={{ height: LINE, borderRadius: 14, borderWidth: 2.5, borderStyle: 'dashed', borderColor: aimed ? '#7c4dff' : c.peg, paddingLeft: 10, justifyContent: 'center' }}>
                <T size={16} lh={21} w="900" color={aimed ? kp().text : p.sub} maxFontSizeMultiplier={1.1}>
                  {i + 1}
                </T>
              </View>
            </Pressable>
          );
        })}

        {full ? null : (
          <T size={16} lh={22} w="900" accessibilityRole="header" style={{ position: 'absolute', left: 0, right: 0, top: words }}>
            {target !== null && aim === target ? t('tl.code.ar.tapFor', { n: target + 1 }) : t('tl.code.ar.tap')}
          </T>
        )}

        {puzzle.pieces.map((piece, k) => {
          const at = slots.findIndex((s) => s?.id === piece.id);
          const placed = at !== -1;
          const bad = placed && wrong.includes(at);
          const text = piece.text.trim();
          return (
            <Strip
              key={piece.id}
              piece={piece}
              grammar={grammar}
              y={placed ? at * STEP : tray + k * STEP}
              placed={placed}
              bad={bad}
              gold={hint?.kind === 'place' ? hint.piece.id === piece.id : hint?.slot === at}
              shine={outcome === 'done' ? 420 + at * 130 : null}
              disabled={finished}
              label={placed ? t(bad ? 'tl.code.ar.wrongA11y' : 'tl.code.ar.placed', { n: at + 1, text }) : t('tl.code.ar.addA11y', { text })}
              onPress={() => (placed ? takeBack(at) : put(piece))}
            />
          );
        })}

        {finished || full ? (
          <View style={{ marginTop: words + 6 }}>
            {outcome === 'done' ? (
              <PopIn delay={500}>
                <Row gap={14} accessibilityRole="alert" style={{ borderRadius: 22, padding: 16, backgroundColor: c.okBg, marginBottom: 4, boxShadow: `0 4px 0 0 ${c.okLip}` }}>
                  <Image source={images.celebrate} contentFit="contain" style={{ width: 78, height: 90 }} accessible={false} accessibilityIgnoresInvertColors />
                  <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
                    <T size={24} lh={30} w="900" color={c.ok} accessibilityRole="header">
                      {t('tl.code.ar.done')}
                    </T>
                    {gain > 0 ? <KPill xp label={`+${gain} XP`} accessibilityLabel={t('tl.xpA11y', { n: gain })} /> : null}
                  </View>
                </Row>
              </PopIn>
            ) : outcome === 'shown' ? (
              <Reveal>
                <OllieSays picture={images.reading} text={t('tl.code.ar.shown')} />
              </Reveal>
            ) : null}
          </View>
        ) : null}
      </View>

      {note && !finished ? (
        <Reveal style={{ marginTop: full ? 0 : 6 }}>
          <OllieSays picture={hint ? images.hint : images.oops} size={62} text={note} tone={hint ? 'plain' : 'no'} />
        </Reveal>
      ) : null}
      {misses >= MISSES_FOR_SHOW && !finished ? <Quiet label={t('tl.code.ar.show')} onPress={show} /> : null}
      <View style={{ marginTop: 14 }}>{finished && !next ? null : <Quiet label={t('tl.code.ar.all')} onPress={() => router.push({ pathname: '/study-tools/code-arrange', params: { language: challenge.language } })} />}</View>
    </ToolPage>
  );
}
