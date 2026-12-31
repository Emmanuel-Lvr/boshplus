import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { images } from '@/assets';
import { CodeEditor, type CodeEditorHandle } from '@/components/code/CodeEditor';
import { ActionMenu, type MenuItem } from '@/components/code/parts';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Btn, Row, T, kp } from '@/components/kit';
import { RoundBtn } from '@/components/kit/SoftParts';
import { Brief } from '@/components/tools/code/Brief';
import { CodeCard, CodeFrame } from '@/components/tools/code/CodeCard';
import { codeHeight, CodePage } from '@/components/tools/code/CodePage';
import { AskFoot, Mono, WinSheet } from '@/components/tools/code/parts';
import { PythonDownload, usePythonAgreed } from '@/components/tools/code/PythonDownload';
import { TestBoard, type BoardTest } from '@/components/tools/code/TestBoard';
import { Head, OllieSays, Quiet, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { Reveal } from '@/components/ui/motion';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent, playSound } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { checkChallenge, type CheckReport, type TestOutcome } from '@/studytools/code/challengeCheck';
import { MISSES_FOR_ANSWER, useChallengeStore } from '@/studytools/code/challengeStore';
import { findChallenge, LANGUAGE_NAME, nextChallenge, type Challenge } from '@/studytools/code/challenges';
import { symbolKeys } from '@/studytools/code/edit';
import { explainError } from '@/studytools/code/explain';
import { grammarFor } from '@/studytools/code/languages';
import { challengePrompt } from '@/studytools/code/ollie';
import { mainFile } from '@/studytools/code/start';
import { TEXT_SIZES, useCodeStore } from '@/studytools/code/store';
import { challengeIn, cppProblem, testName } from '@/studytools/code/words';
import { recordLab, useLabStore } from '@/studytools/game/store';

/** Between one bulb and the next. */
const BULB_MS = 380;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The route: finds the task, or says it is gone. */
export default function TaskRoute() {
  const router = useRouter();
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const generated = useChallengeStore((s) => s.generated);
  const found = findChallenge(id, generated);
  const challenge = useMemo(() => (found ? challengeIn(found, lang) : undefined), [found, lang]);
  if (!challenge) {
    return (
      <ToolPage title={t('tl.code.tk.gone')} fallback="/study-tools/code-challenges" footer={<Btn tone="gold" label={t('tl.code.tk.toAll')} onPress={() => router.replace('/study-tools/code-challenges')} />}>
        <View style={{ marginTop: 30 }}>
          <OllieSays picture={images.thinking} text={t('tl.code.tk.goneBody')} />
        </View>
      </ToolPage>
    );
  }
  return <Task key={challenge.id} challenge={challenge} />;
}

function Task({ challenge }: { challenge: Challenge }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const c = toolInk();
  const calm = useReducedMotion();
  const lang = useSettingsStore((s) => s.language);
  const keyboard = useKeyboardHeight();
  const typing = keyboard > 0;
  const editor = useRef<CodeEditorHandle>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const language = challenge.language;
  const languageName = LANGUAGE_NAME[language];
  const grammar = grammarFor(language, mainFile(language));
  const isSql = language === 'sql';
  const keys = useMemo(() => symbolKeys(language, grammar), [language, grammar]);

  const textSize = useCodeStore((s) => s.textSize);
  const pythonAgreed = usePythonAgreed();
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const misses = useChallengeStore((s) => s.misses[challenge.id] ?? 0);
  const solvedMap = useChallengeStore((s) => s.solved);
  const generated = useChallengeStore((s) => s.generated);
  const runner = useCodeRunner(language, language !== 'python' || pythonAgreed);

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
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => {
      here.current = false;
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

  const [room, setRoom] = useState(520);
  const [above, setAbove] = useState(60);
  const [report, setReport] = useState<CheckReport | null>(null);
  /** The code the report is about, so it goes away as soon as the code changes. */
  const [reportFor, setReportFor] = useState('');
  /** How many bulbs have shown their answer. */
  const [lit, setLit] = useState(0);
  const [checking, setChecking] = useState(false);
  const [gain, setGain] = useState(0);
  const [hint, setHint] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [download, setDownload] = useState(false);
  const testsAt = useRef(0);

  const current = report !== null && reportFor === code ? report : null;
  const told = current !== null && !checking && lit >= current.outcomes.length;
  const won = told && current.solved;
  const failed = told && !current.solved ? current.outcomes.find((o) => !o.passed) : undefined;
  const next = nextChallenge(challenge.id, solvedMap, generated);

  const start = async () => {
    const text = latest.current;
    setChecking(true);
    setReport(null);
    setLit(0);
    setAnswer(false);
    scroller.current?.scrollTo({ y: Math.max(0, testsAt.current - 120), animated: true });
    const result = await checkChallenge(challenge, text, runner.run);
    if (!here.current) return;
    // Recorded before the bulbs light, so leaving early loses nothing.
    let earned = 0;
    if (result.solved) {
      if (useChallengeStore.getState().recordSolved(challenge.id)) {
        // The first time only: it pays the Lab, which applies its daily cap.
        const before = useLabStore.getState().lastGain?.id;
        recordLab('solve', challenge.id);
        const after = useLabStore.getState().lastGain;
        earned = after && after.id !== before ? after.xp : 0;
      } else {
        // Solved before, so no XP, but it still counts as a task solved today (for the daily quest).
        recordLab('redo', challenge.id);
      }
    } else useChallengeStore.getState().recordMiss(challenge.id);
    setGain(earned);
    setReport(result);
    setReportFor(text);
    for (let i = 0; i < result.outcomes.length; i += 1) {
      setLit(i + 1);
      if (!calm) {
        if (result.outcomes[i].passed) playEvent('task.check');
        await wait(BULB_MS);
        if (!here.current) return;
      }
    }
    setChecking(false);
    if (result.solved) {
      haptic.success();
      playSound('complete');
    } else {
      haptic.error();
      playSound('wrong');
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 200);
    }
  };

  const onCheck = () => {
    if (checking) return;
    Keyboard.dismiss();
    flush();
    if (language === 'python' && !pythonAgreed) {
      setDownload(true);
      return;
    }
    void start();
  };

  /** Why one test failed, in the student's language. */
  const trouble = (o: TestOutcome): string | null => {
    if (o.missing) return t('tl.code.tk.defines', { name: o.missing });
    if (o.unsupported) return cppProblem(o.unsupported, lang);
    if (current?.stoppedEarly) return t('tl.code.tk.tooLong');
    if (o.error) return explainError(o.error, language, reportFor, languageName, lang, t).text;
    const sorted = (x: string) => x.split('\n').sort().join('\n');
    return isSql && o.got !== o.expected && sorted(o.got) === sorted(o.expected) ? t('tl.code.tk.order') : null;
  };

  const ask = () => {
    flush();
    const wrong = (current?.outcomes ?? []).filter((o) => !o.passed);
    openTutorWith(challengePrompt(languageName, challenge.brief, latest.current, wrong.map((o) => ({ label: o.label, expected: o.expected, got: o.got, problem: trouble(o) ?? undefined })), lang));
  };

  const items: MenuItem[] = [
    ...(depth.undo > 0 ? [{ id: 'undo', label: t('tl.code.undo'), icon: 'undo' }] : []),
    { id: 'hint', label: t('tl.code.tk.hint'), icon: 'lightbulb' },
    { id: 'reset', label: t('tl.code.tk.reset'), icon: 'restart_alt', destructive: true },
  ];
  const onMenu = (id: string) => {
    if (id === 'undo') undo();
    else if (id === 'hint') {
      setHint(true);
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 200);
    } else {
      Alert.alert(t('tl.code.tk.resetAsk'), t('tl.code.tk.resetBody'), [
        { text: t('tl.code.cancel'), style: 'cancel' },
        {
          text: t('tl.code.tk.reset'),
          style: 'destructive',
          onPress: () => {
            edit(challenge.starter);
            useChallengeStore.getState().clearDraft(challenge.id);
            setReport(null);
            setAnswer(false);
            haptic.select();
          },
        },
      ]);
    }
  };

  const board: BoardTest[] = challenge.tests.map((test, i) => {
    const o = current && i < lit ? current.outcomes[i] : undefined;
    return { name: [test.before, testName(test, lang)].filter(Boolean).join(' '), expected: test.expected, state: o ? (o.passed ? 'on' : 'bad') : 'off' };
  });
  const passed = board.filter((b) => b.state === 'on').length;
  const why = failed ? trouble(failed) : null;
  const value = (label: string, text: string, color: string) => (
    <View style={{ flex: 1, minWidth: 0, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: p.card }}>
      <T size={14} lh={19} w="700" color={p.sub}>
        {label}
      </T>
      <Mono size={text.length > 9 || text.includes('\n') ? 15 : 24} color={color} lines={8}>
        {text}
      </Mono>
    </View>
  );

  const fontSize = TEXT_SIZES[textSize];
  const hidden = { display: typing ? ('none' as const) : ('flex' as const) };
  return (
    <CodePage
      title={challenge.title}
      onBack={() => {
        flush();
        if (router.canGoBack()) router.back();
        else router.replace('/study-tools/code-challenges');
      }}
      right={<RoundBtn icon="more_horiz" label={t('tl.code.more')} onPress={() => setMenu(true)} />}
      onRun={onCheck}
      runLabel={t('tl.code.tk.check')}
      host={runner.host}
      typing={typing}
      keyboard={keyboard}
      keys={keys}
      onKey={(k) => editor.current?.insert(k)}
      onUndo={undo}
      onRedo={redo}
      canUndo={depth.undo > 0}
      canRedo={depth.redo > 0}
      onRoom={setRoom}
      scroller={scroller}
      foot={<AskFoot askLabel={t('tl.code.tk.ask')} onAsk={ask} tone={checking ? 'off' : 'gold'} label={t(checking ? 'tl.code.tk.checking' : failed ? 'tl.code.tk.again' : 'tl.code.tk.check')} disabled={checking} onPress={onCheck} />}
      over={
        <>
          {won ? (
            <WinSheet
              picture
              title={t('tl.code.tk.solved')}
              xp={gain}
              label={t(next ? 'tl.code.tk.nextTask' : 'tl.code.tk.allTasks')}
              onPress={() => (next ? router.replace({ pathname: '/study-tools/code-challenge', params: { id: next.id } }) : router.replace({ pathname: '/study-tools/code-challenges', params: { language } }))}
            />
          ) : null}
          {download ? (
            <PythonDownload
              onClose={() => setDownload(false)}
              onReady={() => {
                acknowledgePython();
                setDownload(false);
                void start();
              }}
              onJavascript={() => router.replace({ pathname: '/study-tools/code-challenges', params: { language: 'javascript' } })}
            />
          ) : null}
        </>
      }
    >
      <View onLayout={(e) => setAbove(Math.round(e.nativeEvent.layout.height))} style={{ paddingBottom: 14 }}>
        <Brief text={challenge.brief} lines={typing ? 2 : undefined} />
      </View>

      {isSql ? (
        <View style={[hidden, { marginBottom: 14 }]}>
          <CodeCard code={challenge.setup ?? ''} grammar="sql" language="sql" name={t('tl.code.tk.data')} size={13} rowHeight={22} maxRows={7} />
          <View style={{ marginTop: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.stage }}>
            <T size={14} lh={19} w="800" color={p.sub}>
              {t('tl.code.tk.get')}
            </T>
            <Mono size={15}>{challenge.tests[0].expected}</Mono>
          </View>
        </View>
      ) : null}

      <CodeFrame language={language} name={t('tl.code.tk.yours')} height={codeHeight(code, fontSize, room, typing, above)}>
        <CodeEditor ref={editor} value={code} onChangeText={edit} grammar={grammar} fontSize={fontSize} errorLine={failed?.error?.line ?? null} accessibilityLabel={t('tl.code.editorA11y', { name: challenge.title })} />
      </CodeFrame>

      <View style={hidden} onLayout={(e) => (testsAt.current = e.nativeEvent.layout.y)}>
        <Head title={t('tl.code.tk.tests')} right={t('tl.code.pr.score', { n: passed, total: board.length })} style={{ marginTop: 18, marginBottom: 6 }} />
        <TestBoard tests={board} />
        {checking && lit === 0 && runner.status !== 'running' && runner.status !== 'ready' ? (
          <T size={15} lh={21} w="700" color={p.sub} accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>
            {runner.status === 'failed' ? t('tl.code.noStart', { name: languageName }) : runner.progress === null ? t('tl.code.getting', { name: languageName }) : t('tl.code.gettingPct', { name: languageName, n: Math.round(runner.progress * 100) })}
          </T>
        ) : null}

        {failed ? (
          <Reveal style={{ marginTop: 14 }}>
            <View accessibilityRole="alert" style={{ borderRadius: 20, padding: 14, gap: 8, backgroundColor: c.noBg }}>
              <Mono size={17} color={c.no} lines={2}>
                {board[current?.outcomes.indexOf(failed) ?? 0]?.name}
              </Mono>
              {why ? (
                <T size={16} lh={23} w="700" color={c.no}>
                  {why}
                </T>
              ) : null}
              {failed.missing || failed.unsupported || failed.error ? null : (
                <Row gap={10} style={{ alignItems: 'stretch' }}>
                  {value(t('tl.code.tk.should'), failed.expected, c.ok)}
                  {value(t('tl.code.tk.gave'), failed.got === '' ? t('tl.code.tk.nothing') : failed.got, c.no)}
                </Row>
              )}
            </View>
          </Reveal>
        ) : null}

        {won ? null : failed || hint ? (
          <Reveal style={{ marginTop: 14 }}>
            <OllieSays picture={images.thinking} size={58} text={challenge.hint} />
          </Reveal>
        ) : (
          <View style={{ marginTop: 8 }}>
            <Quiet icon="lightbulb" label={t('tl.code.tk.hint')} onPress={() => setHint(true)} />
          </View>
        )}

        {!won && misses >= MISSES_FOR_ANSWER ? (
          <View style={{ marginTop: 10 }}>
            <T size={15} lh={21} w="700" color={p.sub} center>
              {t('tl.code.tk.stuck', { n: misses })}
            </T>
            <Quiet label={t(answer ? 'tl.code.tk.hide' : 'tl.code.tk.show')} icon={answer ? 'expand_less' : 'expand_more'} onPress={() => setAnswer((v) => !v)} />
            {answer ? <CodeCard code={challenge.solution} grammar={grammar} language={language} name={mainFile(language)} size={14} rowHeight={26} /> : null}
          </View>
        ) : null}
        {/* Room to see the last bulb over the sheet. */}
        {won ? <View style={{ height: 120 }} /> : null}
      </View>

      <ActionMenu visible={menu} title={challenge.title} items={items} onSelect={onMenu} onClose={() => setMenu(false)} />
    </CodePage>
  );
}
