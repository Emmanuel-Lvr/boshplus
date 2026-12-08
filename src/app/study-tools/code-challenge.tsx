import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, LayoutAnimation, Pressable, ScrollView, Text as RNText, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SUBJECT_ART } from '@/academic/subject-art';
import { showMoment } from '@/components/moments/host';
import { images } from '@/assets';
import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import { SymbolBar } from '@/components/code/parts';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Btn, Col, Foot, IconBtn, K, KCard, KPill, LinkBtn, List, Ms, Note, Pop, Row, RowI, Sect, T, kp } from '@/components/kit';
import { EmptyState } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { checkChallenge, testLabel, type CheckReport } from '@/studytools/code/challengeCheck';
import { MISSES_FOR_ANSWER, useChallengeStore } from '@/studytools/code/challengeStore';
import { findChallenge, LANGUAGE_NAME, LEVEL_NAME, nextChallenge, type Challenge } from '@/studytools/code/challenges';
import { symbolKeys } from '@/studytools/code/edit';
import { grammarFor } from '@/studytools/code/languages';
import { challengePrompt } from '@/studytools/code/ollie';
import { PYTHON_DOWNLOAD_MB } from '@/studytools/code/runner';
import { TEXT_SIZES, useCodeStore } from '@/studytools/code/store';
import { useLabStore, recordLab } from '@/studytools/game/store';


/** The route: finds the challenge, or says it is gone. */
export default function ChallengeRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const generated = useChallengeStore((s) => s.generated);
  const challenge = findChallenge(id, generated);
  if (!challenge) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: kp().bg }}>
        <EmptyState
          title="Challenge not found"
          body="It may have been renamed. Pick one from the list."
          action={<Btn sm tone="soft" label="See the challenges" onPress={() => router.replace('/study-tools/code-challenges')} />}
        />
      </View>
    );
  }
  return <ChallengeScreen key={challenge.id} challenge={challenge} />;
}

function ChallengeScreen({ challenge }: { challenge: Challenge }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const editor = useRef<CodeEditorHandle>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const wantScroll = useRef(false);
  const language = challenge.language;
  const languageName = LANGUAGE_NAME[language];
  const fileName = language === 'python' ? 'main.py' : language === 'javascript' ? 'main.js' : language === 'cpp' ? 'main.cpp' : 'query.sql';
  const grammar = grammarFor(language, fileName);
  const isSql = language === 'sql';
  const keys = useMemo(() => symbolKeys(language, grammar), [language, grammar]);

  const textSize = useCodeStore((s) => s.textSize);
  const pythonNoticeSeen = useCodeStore((s) => s.pythonNoticeSeen);
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const solvedAt = useChallengeStore((s) => s.solved[challenge.id]);
  const misses = useChallengeStore((s) => s.misses[challenge.id] ?? 0);
  const solvedMap = useChallengeStore((s) => s.solved);

  const runner = useCodeRunner(language, language !== 'python' || pythonNoticeSeen);

  // The draft: typed into local state, saved a moment after typing stops (as the editor does for programs).
  const [code, setCode] = useState(() => useChallengeStore.getState().drafts[challenge.id] ?? challenge.starter);
  const latest = useRef(code);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const history = useRef({ past: [] as string[], future: [] as string[], at: 0 });
  /** How many steps undo and redo have (kept in state so the keys can grey out). */
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    useChallengeStore.getState().setDraft(challenge.id, latest.current);
  }, [challenge.id]);
  const apply = useCallback(
    (text: string) => {
      latest.current = text;
      setCode(text);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [flush],
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  const edit = (text: string) => {
    const h = history.current;
    const now = Date.now();
    if (now - h.at > 900 || h.past.length === 0) {
      h.past.push(latest.current);
      if (h.past.length > 100) h.past.shift();
    }
    h.at = now;
    h.future = [];
    setDepth({ undo: h.past.length, redo: 0 });
    apply(text);
  };
  const undo = () => {
    const h = history.current;
    if (h.past.length === 0) return;
    h.future.push(latest.current);
    h.at = 0;
    const previous = h.past.pop() as string;
    setDepth({ undo: h.past.length, redo: h.future.length });
    apply(previous);
  };
  const redo = () => {
    const h = history.current;
    if (h.future.length === 0) return;
    h.past.push(latest.current);
    h.at = 0;
    const later = h.future.pop() as string;
    setDepth({ undo: h.past.length, redo: h.future.length });
    apply(later);
  };

  const [report, setReport] = useState<CheckReport | null>(null);
  /** What the report is about, so it goes away as soon as the code changes. */
  const [reportFor, setReportFor] = useState('');
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: challenge.tests.length });
  const [gain, setGain] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);

  const showReport = report !== null && reportFor === code;
  const solved = solvedAt !== undefined || (showReport && report.solved);
  const generatedList = useChallengeStore((s) => s.generated);
  const next = nextChallenge(challenge.id, solvedMap, generatedList);
  const failing = showReport ? report.outcomes.filter((o) => !o.passed) : [];

  const confirmPython = (then: () => void) => {
    if (language !== 'python' || pythonNoticeSeen) {
      then();
      return;
    }
    Alert.alert('Download Python?', `Running Python needs a one-time download of about ${PYTHON_DOWNLOAD_MB} MB from the internet. After that it stays on your phone.`, [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Download and check',
        onPress: () => {
          acknowledgePython();
          then();
        },
      },
    ]);
  };

  const onCheck = () => {
    if (checking) return;
    Keyboard.dismiss();
    flush();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    confirmPython(async () => {
      const text = latest.current;
      setChecking(true);
      setReport(null);
      setAnswerOpen(false);
      setProgress({ done: 0, total: challenge.tests.length });
      const result = await checkChallenge(challenge, text, runner.run, (done, total) => setProgress({ done, total }));
      setChecking(false);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setReport(result);
      setReportFor(text);
      // The result is below the task and the editor: bring it into view once it has been laid out.
      wantScroll.current = true;
      if (result.solved) {
        haptic.success();
        playSound('complete');
        const store = useChallengeStore.getState();
        let earned = 0;
        if (store.recordSolved(challenge.id)) {
          // The first time only: it pays the Lab, which applies its daily cap.
          const before = useLabStore.getState().lastGain?.id;
          recordLab('solve', challenge.id);
          const after = useLabStore.getState().lastGain;
          earned = after && after.id !== before ? after.xp : 0;
          setGain(earned);
        } else {
          // Solved before, so no XP, but it still counts as a challenge solved today (for the daily quest).
          recordLab('redo', challenge.id);
          setGain(0);
        }
        // The checks light up and PASSED stamps across the code (canvas "BoshPlus more app moments", board 3).
        showMoment({ kind: 'code', props: { title: challenge.title, language: languageName, code: text.split('\n').slice(0, 5), checks: result.outcomes.map((o) => o.label), xp: earned } });
      } else {
        haptic.error();
        playSound('wrong');
        useChallengeStore.getState().recordMiss(challenge.id);
      }
    });
  };

  const ask = () => {
    flush();
    openTutorWith(
      challengePrompt(
        languageName,
        challenge.brief,
        latest.current,
        failing.map((o) => ({ label: o.label, expected: o.expected, got: o.got, problem: o.problem })),
      ),
    );
  };

  const startAgain = () =>
    Alert.alert('Start again?', 'Your code goes back to the starter. You can undo it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Start again',
        style: 'destructive',
        onPress: () => {
          edit(challenge.starter);
          useChallengeStore.getState().clearDraft(challenge.id);
          setReport(null);
          setAnswerOpen(false);
          haptic.select();
        },
      },
    ]);

  const typing = keyboard > 0;
  const examples = challenge.tests.slice(0, 2);
  const canShowAnswer = !solved && misses >= MISSES_FOR_ANSWER;

  const p = kp();
  const mono = { fontFamily: MONO, fontWeight: '800' as const, fontSize: 15, lineHeight: 22, color: p.text };
  const flat = (text: string) => text.replace(/\n/g, ' ; ');
  const goBack = () => {
    flush();
    if (router.canGoBack()) router.back();
    else router.replace('/study-tools/code-challenges');
  };
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top, paddingBottom: typing ? keyboard : 0 }}>
      {runner.host}
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 }}>
        <IconBtn icon="arrow_back" label="Go back" onPress={goBack} />
        <Col f1>
          <T k="h3" numberOfLines={1} accessibilityRole="header">
            {challenge.title}
          </T>
          <T k="tag" color={p.sub} numberOfLines={1}>
            Level {challenge.level} · {LEVEL_NAME[challenge.level]} · {LANGUAGE_NAME[language]}
            {challenge.generated ? ' · Made for you' : ''}
          </T>
        </Col>
        <IconBtn icon="restart_alt" label="Start again from the starter" onPress={startAgain} />
        {solved ? <KPill tone="mint" icon="check_circle" label="SOLVED" style={{ marginRight: 10 }} /> : <KPill xp label="+10 XP" style={{ marginRight: 10 }} />}
      </View>

      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        onContentSizeChange={() => {
          if (!wantScroll.current) return;
          wantScroll.current = false;
          scroller.current?.scrollToEnd({ animated: true });
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 16 }}
      >
        <KCard style={{ gap: 8 }}>
          <T k="tag" color={p.primary}>
            The task · {challenge.topic}
          </T>
          <T k="blg" w="700" numberOfLines={typing ? 2 : undefined}>
            {challenge.brief}
          </T>
        </KCard>

        {!typing && isSql ? (
          <List>
            <RowI>
              <Image source={SUBJECT_ART.databases} contentFit="contain" style={{ width: 36, height: 36 }} accessible={false} />
              <Col f1>
                <T k="tag" color={p.sub}>
                  The data
                </T>
                <RNText style={[mono, { fontSize: 13, lineHeight: 19 }]}>{(challenge.setup ?? '').replace(/\s+$/, '')}</RNText>
              </Col>
            </RowI>
            <RowI last>
              <ArtIcon name="ui-flag" size={36} />
              <Col f1>
                <T k="tag" color={p.sub}>
                  You should get
                </T>
                <RNText style={mono}>{challenge.tests[0].expected}</RNText>
              </Col>
            </RowI>
          </List>
        ) : null}

        {!typing && !isSql ? (
          <Col gap={8}>
            <Sect
              title="Examples"
              right={
                <T k="tag" color={p.sub}>
                  Input → prints
                </T>
              }
            />
            <Col gap={8}>
              {examples.map((x) => (
                <KCard key={testLabel(x)} tight flat>
                  <Row gap={8} between>
                    <RNText numberOfLines={2} style={[mono, { flex: 1 }]}>
                      {[x.before, x.expr ?? `${x.label}: ${x.stdin}`].filter(Boolean).join('  ')}
                    </RNText>
                    <Row gap={6}>
                      <Ms name="arrow_forward" size={18} color={p.mute} />
                      <RNText style={[mono, { fontWeight: '900' }]}>{flat(x.expected)}</RNText>
                    </Row>
                  </Row>
                </KCard>
              ))}
            </Col>
          </Col>
        ) : null}

        <Col gap={8}>
          <Sect
            title="Your Code"
            right={
              <T k="tag" color={p.sub}>
                Tap to edit
              </T>
            }
          />
          <View style={{ height: typing ? 220 : 280, borderRadius: 16, overflow: 'hidden' }}>
            <CodeEditor ref={editor} value={code} onChangeText={edit} grammar={grammar} fontSize={TEXT_SIZES[textSize]} accessibilityLabel={`Code editor, ${challenge.title}`} />
          </View>
        </Col>

        {!typing ? (
          <>
            {checking ? (
              <Note icon="hourglass_top">{runner.status === 'starting' ? runner.message || 'Getting ready…' : `Checking test ${Math.min(progress.done + 1, progress.total)} of ${progress.total}...`}</Note>
            ) : null}

            {!showReport && !checking ? (
              <>
                <Note icon="fact_check">
                  I run your code against {challenge.tests.length} {challenge.tests.length === 1 ? 'test' : 'tests'}. If one fails, I show you what I expected and what your code printed.
                </Note>
                <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => setHintOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: hintOpen }} accessibilityLabel={hintOpen ? `Hint: ${challenge.hint}` : 'Need a hint? Ollie gives a nudge, not the answer'}>
                  <Row gap={12} top={hintOpen}>
                    <Image source={images.hint} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                    <Col f1>
                      <T k="b" w="800" color={p.violetInk}>
                        {hintOpen ? 'A nudge from Ollie' : 'Need a hint?'}
                      </T>
                      <T k="sm" color={p.sub}>
                        {hintOpen ? challenge.hint : 'Ollie gives a nudge, not the answer'}
                      </T>
                    </Col>
                    <Ms name={hintOpen ? 'expand_less' : 'arrow_forward'} color={p.violetInk} />
                  </Row>
                </KCard>
              </>
            ) : null}

            {showReport && !checking ? (
              <>
                {report.solved ? (
                  <Pop>
                    <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
                      <Row gap={12} accessibilityRole="alert">
                        <Image source={images.celebrate} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Ollie cheering" />
                        <Col gap={2} f1>
                          <T k="h3">Solved!</T>
                          <T k="sm" color={p.sub}>
                            Your code passed all {report.total} tests.
                          </T>
                        </Col>
                        {gain > 0 ? <KPill xp label={`+${gain} XP`} /> : null}
                      </Row>
                    </KCard>
                  </Pop>
                ) : (
                  <KCard tight borderColor={K.violet} lipColor={K.violet}>
                    <Row gap={12} top accessibilityRole="alert">
                      <Image source={images.oops} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                      <Col f1>
                        <T k="b" w="800">
                          {report.stoppedEarly ? 'Your code ran for too long' : `${report.passed} of ${report.total} tests passed`}
                        </T>
                        <T k="sm" color={p.sub}>
                          {report.stoppedEarly ? 'Check for a loop that never ends.' : 'Look at the ones that did not, then change your code and check again.'}
                        </T>
                      </Col>
                    </Row>
                  </KCard>
                )}

                <Col gap={8}>
                  <Sect
                    title="Tests"
                    right={
                      <T k="tag" color={report.solved ? p.mintInk : p.roseInk}>
                        {report.passed} of {report.total} passed
                      </T>
                    }
                  />
                  <List>
                    {report.outcomes.map((o, i) => (
                      <RowI key={o.label} last={i === report.outcomes.length - 1} style={{ alignItems: 'flex-start' }}>
                        <Ms name={o.passed ? 'check_circle' : 'cancel'} fill color={o.passed ? p.mintInk : p.roseInk} />
                        <Col gap={2} f1>
                          <Row gap={8}>
                            <RNText numberOfLines={2} style={[mono, { flex: 1 }]}>
                              {o.label}
                            </RNText>
                            {o.passed ? (
                              <>
                                <T k="sm" color={p.sub}>
                                  {isSql ? 'returned' : 'printed'}
                                </T>
                                <RNText numberOfLines={1} style={[mono, { fontWeight: '900', maxWidth: 110 }]}>
                                  {flat(o.expected)}
                                </RNText>
                              </>
                            ) : null}
                          </Row>
                          {!o.passed ? (
                            o.problem ? (
                              <T k="sm" color={p.roseInk}>
                                {o.problem}
                              </T>
                            ) : (
                              <T k="sm" color={p.sub}>
                                Expected <RNText style={{ fontFamily: MONO, fontWeight: '700', color: p.text }}>{flat(o.expected)}</RNText>, but your {isSql ? 'query returned' : 'code printed'} <RNText style={{ fontFamily: MONO, fontWeight: '700', color: p.text }}>{o.got === '' ? 'nothing' : flat(o.got)}</RNText>
                              </T>
                            )
                          ) : null}
                          {!o.passed && o.tip ? (
                            <T k="sm" color={p.sub}>
                              {o.tip}
                            </T>
                          ) : null}
                        </Col>
                      </RowI>
                    ))}
                  </List>
                </Col>
              </>
            ) : null}

            {canShowAnswer ? (
              <KCard tight style={{ gap: 8 }}>
                <T k="sm" color={p.sub}>
                  Stuck after {misses} tries? Look at one way to do it, then close it and write your own.
                </T>
                <LinkBtn label={answerOpen ? 'Hide the worked answer' : 'Show a worked answer'} onPress={() => setAnswerOpen((v) => !v)} />
                {answerOpen ? (
                  <View style={{ borderRadius: 16, padding: 14, backgroundColor: K.ink }}>
                    <RNText selectable style={{ fontFamily: MONO, fontSize: 13, lineHeight: 20, color: '#e8e6ff' }}>
                      {challenge.solution.replace(/\s+$/, '')}
                    </RNText>
                  </View>
                ) : null}
              </KCard>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {typing ? <SymbolBar keys={keys} onKey={(k) => editor.current?.insert(k)} onUndo={undo} onRedo={redo} canUndo={depth.undo > 0} canRedo={depth.redo > 0} onDone={() => Keyboard.dismiss()} /> : null}

      <Foot style={{ paddingBottom: typing ? 8 : insets.bottom + 8 }}>
        <Row gap={10}>
          <Pressable accessibilityRole="button" accessibilityLabel="Ask Ollie for help with this challenge" onPress={ask} style={{ width: 56, height: 56, marginBottom: 5, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: p.violetBg, borderWidth: 1.5, borderColor: K.violet }}>
            <Ms name="psychology" fill color={p.violetInk} />
          </Pressable>
          {solved && showReport ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Check my code again" onPress={onCheck} style={{ width: 56, height: 56, marginBottom: 5, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 4px 0 0 ${p.line}` }}>
              <Ms name="replay" color={p.text} />
            </Pressable>
          ) : null}
          {solved && showReport ? (
            <Btn flex label={next ? 'Next challenge' : 'All challenges'} onPress={() => (next ? router.replace({ pathname: '/study-tools/code-challenge', params: { id: next.id } }) : router.replace('/study-tools/code-challenges'))} />
          ) : (
            <Btn flex tone={checking ? 'off' : 'mint'} icon={checking ? undefined : 'fact_check'} label={checking ? 'Checking…' : solved ? 'Check my code' : 'Check my code (+10 XP)'} disabled={checking} onPress={onCheck} />
          )}
        </Row>
      </Foot>
    </View>
  );
}
