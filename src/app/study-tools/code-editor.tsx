import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, Share, Text as RNText, View, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { CodeEditor, lineHeightFor, MONO, PAD_TOP, type CodeEditorHandle } from '@/components/code/CodeEditor';
import CodeSandbox from '@/components/code/CodeSandbox';
import { ActionMenu, LanguageLogo, TextPrompt, type MenuItem } from '@/components/code/parts';
import { useAutosave } from '@/components/code/useAutosave';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { CodeFrame } from '@/components/tools/code/CodeCard';
import { codeHeight, CodePage } from '@/components/tools/code/CodePage';
import { Beam, BEAM_MS, CodeBug, LoopArrow } from '@/components/tools/code/Overlays';
import { AskFoot } from '@/components/tools/code/parts';
import { PythonDownload, usePythonAgreed } from '@/components/tools/code/PythonDownload';
import { AnswersCard, BugCard, BugGone, EndlessCard, ProgramOutput, type OutputState } from '@/components/tools/code/RunOutput';
import { SlowMotion } from '@/components/tools/code/SlowMotion';
import { OllieSays, Quiet, ToolPage } from '@/components/tools/ToolKit';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT, type StringKey } from '@/i18n';
import { parseTrace, tracedPython } from '@/lib/code-trace';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { prepareCpp } from '@/studytools/code/cppCheck';
import { lineCount, normalizeTyped, symbolKeys } from '@/studytools/code/edit';
import { examplesFor, type Example } from '@/studytools/code/examples';
import { explainError, stuckName } from '@/studytools/code/explain';
import { asksForInput, fileLabel, getLanguage, grammarFor, type LanguageId } from '@/studytools/code/languages';
import { errorPrompt, explainPrompt } from '@/studytools/code/ollie';
import { composeWebPage, parseMessage, type RunResult } from '@/studytools/code/runner';
import { slowFrames, type SlowFrame } from '@/studytools/code/slow';
import { TEXT_SIZES, useCodeStore, type Program, type TextSize } from '@/studytools/code/store';
import { cppProblem, exampleIn, languageLimits, languageName } from '@/studytools/code/words';
import { recordLab } from '@/studytools/game/store';

/** A run longer than this offers a way to stop it. */
const LONG_RUN_MS = 1500;

interface ConsoleLine {
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

/** The route: finds the program, or says it is gone. */
export default function CodeEditorRoute() {
  const router = useRouter();
  const t = useT();
  const { program: id } = useLocalSearchParams<{ program?: string }>();
  const program = useCodeStore((s) => (id ? s.programs[id] : undefined));
  if (!program) {
    return (
      <ToolPage title={t('tl.code.gone')} fallback="/study-tools/code" footer={<Btn tone="gold" label={t('tl.code.toHome')} onPress={() => router.replace('/study-tools/code')} />}>
        <View style={{ marginTop: 30 }}>
          <OllieSays picture={images.thinking} text={t('tl.code.goneBody')} />
        </View>
      </ToolPage>
    );
  }
  return <Editor key={program.id} program={program} />;
}

/** Violet curtain that slides off the page each time it is built again. */
function Curtain({ at }: { at: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (calm || at === 0) return;
    v.value = 0;
    v.value = withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) });
  }, [at, calm, v]);
  const anim = useAnimatedStyle(() => ({ width: `${(1 - v.value) * 100}%` }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 0, top: 0, bottom: 0, backgroundColor: '#7c4dff' }, anim]} />;
}

const PARTS: Record<string, { note: StringKey; color: string }> = {
  HTML: { note: 'tl.code.web.html', color: '#c2410c' },
  CSS: { note: 'tl.code.web.css', color: '#2f5fd0' },
  JavaScript: { note: 'tl.code.web.js', color: '#7a5600' },
};

function Editor({ program }: { program: Program }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const lang = useSettingsStore((s) => s.language);
  const calm = useReducedMotion();
  const keyboard = useKeyboardHeight();
  const language = getLanguage(program.language)!;
  const isWeb = program.language === 'web';
  const textLanguage = (isWeb ? 'javascript' : program.language) as Exclude<LanguageId, 'web'>;
  const name = languageName(program.language, lang);

  const setInput = useCodeStore((s) => s.setInput);
  const rename = useCodeStore((s) => s.rename);
  const remove = useCodeStore((s) => s.remove);
  const pythonAgreed = usePythonAgreed();
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const textSize = useCodeStore((s) => s.textSize);
  const setTextSize = useCodeStore((s) => s.setTextSize);

  const files = useAutosave(program.id);
  const editor = useRef<CodeEditorHandle>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const fileNames = program.files.map((f) => f.name);
  const [active, setActive] = useState(fileNames[0]);
  const current = fileNames.includes(active) ? active : fileNames[0];
  const code = files.drafts[current] ?? '';
  const grammar = grammarFor(program.language, current);
  const keys = useMemo(() => symbolKeys(program.language, grammar), [program.language, grammar]);

  // Text languages run in their own engine (Python, JavaScript, SQL, or the C / C++ interpreter); a web page is shown in a frame.
  const engine = language.engine === 'web' ? 'javascript' : language.engine;
  const runner = useCodeRunner(engine, !isWeb && (language.engine !== 'python' || pythonAgreed));

  const [room, setRoom] = useState(520);
  const [answering, setAnswering] = useState(false);
  const typing = keyboard > 0 && !answering;
  const answersAt = useRef(0);

  const [running, setRunning] = useState(false);
  /** It has been running long enough to be worth stopping. */
  const [long, setLong] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  /** What was translated for the C interpreter on the last run. */
  const [notes, setNotes] = useState<string[]>([]);
  /** The code the last result belongs to, so a marked line fades as soon as that line may have changed. */
  const [codeAtRun, setCodeAtRun] = useState('');
  /** The bug on the page: it walks in when a run fails, and jumps off when the next one works. */
  const [bug, setBug] = useState<{ line: number; gone: boolean; run: number } | null>(null);
  const [cured, setCured] = useState(false);
  const runs = useRef(0);

  const [download, setDownload] = useState(false);
  const [slow, setSlow] = useState<{ frames: SlowFrame[]; cut: boolean } | null>(null);
  const [slowing, setSlowing] = useState(false);
  const [menu, setMenu] = useState<'main' | 'examples' | 'size' | null>(null);
  const [renaming, setRenaming] = useState(false);

  // Web page: what the frame shows, what it logged, and which text it was built from. The session stamps the page so a page
  // left over from an earlier screen (iOS recycles the web view) is ignored.
  const [pageSession] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const [page, setPage] = useState(() => composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content })), pageSession));
  const [pageKey, setPageKey] = useState(0);
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [builtFrom, setBuiltFrom] = useState(() => program.files.map((f) => files.drafts[f.name] ?? f.content).join('\u0000'));
  const ranRef = useRef(false);
  const draftSignature = fileNames.map((n) => files.drafts[n] ?? '').join('\u0000');

  const same = codeAtRun === code;
  const markedLine = !isWeb && same && result?.error?.line && result.error.line <= lineCount(code) ? result.error.line : null;
  const failure = result?.error && !result.timedOut && result.error.name !== 'Stopped' && result.error.name !== 'RuntimeError' && result.error.name !== 'Busy' ? result.error : null;
  const explained = failure ? explainError(failure, textLanguage, codeAtRun, name, lang, t) : null;
  const state: OutputState = running ? (runner.status === 'running' ? 'running' : runner.status === 'failed' ? 'failed' : 'getting') : result?.error?.name === 'RuntimeError' || (runner.status === 'failed' && !result) ? 'failed' : result ? 'done' : 'before';

  const start = async () => {
    const prepared = language.engine === 'cpp' ? prepareCpp(code) : null;
    runs.current += 1;
    const run = runs.current;
    setCodeAtRun(code);
    setCured(false);
    if (prepared?.problem) {
      // Said in plain words instead of being sent to an interpreter that cannot read it.
      setNotes([]);
      setResult({ ok: false, lines: [], ms: 0, error: { name: 'NotAvailable', message: cppProblem(prepared.problem, lang), line: prepared.problem.line } });
      setBug(null);
      haptic.error();
      playEvent('action.failed');
      return;
    }
    setNotes((prepared?.notes ?? []).map((n) => t(n.startsWith('new and delete') ? 'tl.code.note.heap' : 'tl.code.note.null')));
    setResult(null);
    setRunning(true);
    setLong(false);
    const clock = setTimeout(() => setLong(true), LONG_RUN_MS);
    // A quick program waits for the light to reach the last line, so the output never beats it.
    const [res] = await Promise.all([runner.run({ code: prepared?.code ?? code, stdin: program.input }), calm ? null : new Promise((done) => setTimeout(done, BEAM_MS))]);
    clearTimeout(clock);
    setLong(false);
    setRunning(false);
    setResult(res);
    if (res.ok) {
      const chased = bug !== null && !bug.gone;
      setBug((b) => (b ? { ...b, gone: true } : null));
      setCured(chased);
      haptic.success();
      if (chased) playEvent('task.check');
      recordLab('run', program.language);
    } else {
      const at = res.error?.line;
      setBug(!res.timedOut && res.error?.name !== 'Stopped' && at && at <= lineCount(code) ? { line: at, gone: false, run } : null);
      haptic.error();
      if (res.error?.name !== 'Stopped') playEvent('action.failed');
    }
  };

  const refreshPage = () => {
    setPage(composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content })), pageSession));
    setBuiltFrom(draftSignature);
    setLines([]);
    setPageKey((k) => k + 1);
  };

  const onRun = () => {
    if (running || slowing) return;
    Keyboard.dismiss();
    files.flush();
    if (isWeb) {
      ranRef.current = true;
      refreshPage();
      scroller.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (program.language === 'python' && !pythonAgreed) {
      setDownload(true);
      return;
    }
    void start();
  };

  /** Runs the program once more under Python's own step recorder, then opens the steps. */
  const onSlow = async () => {
    if (slowing || running) return;
    setSlowing(true);
    const res = await runner.run({ code: tracedPython(code), stdin: program.input });
    setSlowing(false);
    const { steps, cut } = parseTrace(res.lines);
    const frames = res.ok ? slowFrames(code, steps, t) : [];
    if (frames.length === 0) {
      Alert.alert(t('tl.code.slow.title'), t('tl.code.slow.failed'));
      return;
    }
    playEvent('sheet.open');
    setSlow({ frames, cut: cut || !!res.truncated });
  };

  // Stable on purpose: Expo hands a function prop to the web side by identity, so it must not change between renders.
  const onPageMessage = useCallback(
    async (data: string) => {
      const m = parseMessage(data);
      if (!m) return;
      // A page left over from an earlier screen (iOS recycles the web view) is not ours.
      if ((m.session ?? '') !== pageSession.replace(/[^A-Za-z0-9]/g, '')) return;
      if (m.type === 'console') setLines((l) => (l.length >= 200 ? l : [...l, { level: m.level, text: m.text }]));
      else if (m.type === 'pageerror') setLines((l) => [...l, { level: 'error', text: m.message }]);
      else if (m.type === 'loaded' && ranRef.current) {
        ranRef.current = false;
        recordLab('run', 'web');
      }
      // setLines is a state setter (stable): listed because the compiler infers it.
    },
    [setLines, pageSession],
  );

  /** Selects the word to change (or its whole line), which raises the keyboard and scrolls the line into view. */
  const goToLine = () => {
    if (!markedLine) return;
    const rows = code.split('\n');
    let from = 0;
    for (let i = 0; i < markedLine - 1; i += 1) from += rows[i].length + 1;
    const row = rows[markedLine - 1];
    const word = explained?.word ? row.search(new RegExp(`\\b${explained.word.replace(/\$/g, '\\$')}\\b`)) : -1;
    haptic.select();
    if (word >= 0 && explained?.word) editor.current?.select(from + word, from + word + explained.word.length);
    else editor.current?.select(from, from + row.length);
  };

  const allFilesText = () => program.files.map((f) => `/* ${f.name} */\n${files.drafts[f.name] ?? f.content}`).join('\n\n');
  const ask = () => {
    files.flush();
    const text = isWeb ? allFilesText() : code;
    openTutorWith(failure && same ? errorPrompt(name, text, failure, lang) : explainPrompt(name, text, lang));
  };

  const forget = () => {
    setResult(null);
    setBug(null);
    setCured(false);
  };

  const loadExample = (example: Example) =>
    Alert.alert(t('tl.code.exampleAsk'), t('tl.code.exampleBody'), [
      { text: t('tl.code.cancel'), style: 'cancel' },
      {
        text: t('tl.code.replace'),
        onPress: () => {
          files.load(example.files, example.input);
          setActive(example.files[0].name);
          forget();
          if (isWeb) setPage(composeWebPage(example.files, pageSession));
        },
      },
    ]);

  const sizeName = (size: TextSize) => t(`tl.code.size.${size}` as StringKey);
  const menuItems: MenuItem[] = [
    ...(files.canUndo(current) ? [{ id: 'undo', label: t('tl.code.undo'), icon: 'undo' }] : []),
    { id: 'rename', label: t('tl.code.menu.rename'), icon: 'edit' },
    { id: 'examples', label: t('tl.code.menu.examples'), icon: 'auto_awesome' },
    { id: 'size', label: t('tl.code.menu.size', { size: sizeName(textSize) }), icon: 'format_size' },
    { id: 'paste', label: t('tl.code.menu.paste'), icon: 'content_paste' },
    { id: 'copy', label: t('tl.code.menu.copy'), icon: 'content_copy' },
    { id: 'share', label: t('tl.code.menu.share'), icon: 'ios_share' },
    { id: 'delete', label: t('tl.code.menu.delete'), icon: 'delete', destructive: true },
  ];
  const sizeItems: MenuItem[] = (['small', 'medium', 'large'] as TextSize[]).map((size) => ({ id: `size:${size}`, label: sizeName(size), icon: size === textSize ? 'check_circle' : 'radio_button_unchecked' }));
  const examples = examplesFor(program.language);
  const exampleItems: MenuItem[] = examples.map((e) => ({ id: e.id, label: exampleIn(e, lang).title, icon: 'description' }));

  const onMenu = async (id: string) => {
    if (menu === 'size') {
      const chosen = id.replace('size:', '') as TextSize;
      if (chosen in TEXT_SIZES) setTextSize(chosen);
      return;
    }
    if (menu === 'examples') {
      const e = examples.find((x) => x.id === id);
      if (e) loadExample(e);
      return;
    }
    if (id === 'undo') files.undo(current);
    else if (id === 'rename') setRenaming(true);
    // One sheet has to be gone before the next can open.
    else if (id === 'size') setTimeout(() => setMenu('size'), 50);
    else if (id === 'examples') setTimeout(() => setMenu('examples'), 50);
    else if (id === 'paste') {
      const text = normalizeTyped((await Clipboard.getStringAsync().catch(() => '')) ?? '');
      if (text.trim() === '') {
        Alert.alert(t('tl.code.pasteNone'), t('tl.code.pasteNoneBody'));
        return;
      }
      Alert.alert(t('tl.code.pasteAsk'), t('tl.code.pasteBody'), [
        { text: t('tl.code.cancel'), style: 'cancel' },
        {
          text: t('tl.code.replace'),
          onPress: () => {
            files.edit(current, text);
            forget();
            haptic.success();
          },
        },
      ]);
    } else if (id === 'copy') {
      await Clipboard.setStringAsync(isWeb ? allFilesText() : code);
      haptic.success();
      playEvent('clipboard.copy');
    } else if (id === 'share') await Share.share({ message: isWeb ? allFilesText() : code, title: program.name }).catch(() => {});
    else if (id === 'delete') {
      Alert.alert(t('tl.code.deleteAsk'), t('tl.code.deleteBody', { name: program.name }), [
        { text: t('tl.code.cancel'), style: 'cancel' },
        {
          text: t('tl.code.delete'),
          style: 'destructive',
          onPress: () => {
            remove(program.id);
            playEvent('item.deleted');
            router.replace('/study-tools/code');
          },
        },
      ]);
    }
  };

  const fontSize = TEXT_SIZES[textSize];
  const lineHeight = lineHeightFor(fontSize);
  const looping = !isWeb && ((running && long && runner.status === 'running') || (!!result?.timedOut && same));
  const loopLine = Math.max(1, code.split('\n').findIndex((l) => /^\s*(while|for)\b/.test(l)) + 1);
  const overlay = isWeb ? undefined : (
    <>
      {bug ? <CodeBug key={bug.run} line={Math.min(bug.line, lineCount(code))} lineHeight={lineHeight} gone={bug.gone} /> : null}
      {looping ? (
        <View style={{ position: 'absolute', right: 20, top: PAD_TOP + (loopLine - 1) * lineHeight }}>
          <LoopArrow spinning={running} />
        </View>
      ) : running && runner.status === 'running' ? (
        <Beam lines={lineCount(code)} lineHeight={lineHeight} />
      ) : null}
    </>
  );

  const hidden = { display: typing ? ('none' as const) : ('flex' as const) };
  const needsInput = !isWeb && asksForInput(program.language, code);
  const stale = isWeb && builtFrom !== draftSignature;
  return (
    <CodePage
      title={program.name}
      onBack={() => {
        files.flush();
        if (router.canGoBack()) router.back();
        else router.replace('/study-tools/code');
      }}
      right={<RoundBtn icon="more_horiz" label={t('tl.code.more')} onPress={() => setMenu('main')} />}
      onRun={onRun}
      runLabel={t('tl.code.run')}
      host={runner.host}
      typing={typing}
      keyboard={keyboard}
      keys={keys}
      onKey={(k) => editor.current?.insert(k)}
      onUndo={() => files.undo(current)}
      onRedo={() => files.redo(current)}
      canUndo={files.canUndo(current)}
      canRedo={files.canRedo(current)}
      onRoom={setRoom}
      scroller={scroller}
      foot={
        running && long ? (
          <AskFoot askLabel={t('tl.code.ask')} onAsk={ask} tone="danger" icon="stop" label={t('tl.code.stop')} onPress={runner.stop} />
        ) : (
          <AskFoot askLabel={t('tl.code.ask')} onAsk={ask} tone={running ? 'off' : 'gold'} label={t(running ? 'tl.code.running' : result ? 'tl.code.runAgain' : 'tl.code.run')} disabled={running} onPress={onRun} />
        )
      }
      over={
        <>
          {download ? (
            <PythonDownload
              onClose={() => setDownload(false)}
              onReady={() => {
                acknowledgePython();
                setDownload(false);
                void start();
              }}
              onJavascript={() => router.replace({ pathname: '/study-tools/code-new', params: { language: 'javascript' } })}
            />
          ) : null}
          {slow ? <SlowMotion code={codeAtRun} name={current} frames={slow.frames} cut={slow.cut} onClose={() => setSlow(null)} /> : null}
        </>
      }
    >
      {isWeb ? (
        <View style={hidden}>
          <View style={{ height: 262, borderRadius: 20, backgroundColor: '#ffffff', marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
            <Row gap={8} style={{ height: 42, paddingHorizontal: 14, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: soft().track }}>
              <LanguageLogo language="web" size={22} />
              <T size={15} lh={20} w="900" color={soft().ink} style={{ flex: 1 }}>
                {t('tl.code.web.page')}
              </T>
              {stale ? (
                <T size={14} lh={19} w="800" color={soft().ink}>
                  {t('tl.code.web.stale')}
                </T>
              ) : null}
            </Row>
            <View style={{ flex: 1, overflow: 'hidden', borderBottomLeftRadius: 20, borderBottomRightRadius: 20 }}>
              <CodeSandbox html={page.html} reload={pageKey} session={pageSession} job={null} onMessage={onPageMessage} dom={{ style: { flex: 1 }, containerStyle: { flex: 1 }, scrollEnabled: true }} />
              <Curtain at={pageKey} />
            </View>
          </View>

          <Row gap={10} accessibilityRole="tablist" style={{ marginTop: 14, marginBottom: 16 }}>
            {fileNames.map((n) => {
              const label = fileLabel(n);
              const part = PARTS[label] ?? PARTS.HTML;
              const on = n === current;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${label}, ${t(part.note)}`}
                  onPress={() => {
                    haptic.select();
                    playEvent('segment.change');
                    setActive(n);
                  }}
                  style={{ flex: 1, opacity: on ? 1 : 0.6 }}
                >
                  <View style={{ height: 64, borderRadius: 16, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: part.color, transform: [{ translateY: on ? -3 : 0 }], boxShadow: on ? '0 4px 0 0 rgba(0,0,0,.28)' : undefined }}>
                    <T size={15} lh={20} w="900" color="#ffffff" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
                      {label}
                    </T>
                    <T size={14} lh={18} w="700" color="#ffffff" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
                      {t(part.note)}
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </Row>
        </View>
      ) : null}

      <CodeFrame language={program.language} name={current} height={codeHeight(code, fontSize, room, typing)}>
        <CodeEditor ref={editor} value={code} onChangeText={(text) => files.edit(current, text)} errorLine={markedLine} grammar={grammar} fontSize={fontSize} overlay={overlay} accessibilityLabel={t('tl.code.editorA11y', { name: current })} />
      </CodeFrame>

      <View style={hidden}>
        {isWeb ? (
          lines.length > 0 || page.warnings.length > 0 ? (
            <View style={{ marginTop: 16, borderRadius: 20, paddingHorizontal: 16, paddingBottom: 14, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
              <Row between>
                <T size={16} lh={21} w="900" accessibilityRole="header">
                  {t('tl.code.web.says')}
                </T>
                {lines.length > 0 ? <Quiet label={t('tl.code.web.clear')} onPress={() => setLines([])} /> : null}
              </Row>
              {page.warnings.map((w) => (
                <T key={w} size={15} lh={21} w="700" color={p.goldInk}>
                  {t('tl.code.web.noFile', { name: w.split(' ')[0] })}
                </T>
              ))}
              {lines.map((l, i) => (
                <RNText key={i} selectable maxFontSizeMultiplier={1.2} style={{ color: l.level === 'error' ? p.roseInk : l.level === 'warn' ? p.goldInk : p.text, fontFamily: MONO, fontSize: 15, lineHeight: 22 }}>
                  {l.level === 'error' ? `${t('tl.code.web.error')} ` : l.level === 'warn' ? `${t('tl.code.web.warning')} ` : ''}
                  {l.text}
                </RNText>
              ))}
            </View>
          ) : null
        ) : (
          <>
            {needsInput ? (
              <View onLayout={(e) => (answersAt.current = e.nativeEvent.layout.y)}>
                <AnswersCard
                  language={textLanguage}
                  value={program.input}
                  onChange={(text) => setInput(program.id, text)}
                  onFocus={() => {
                    setAnswering(true);
                    setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 250);
                  }}
                  onBlur={() => setAnswering(false)}
                />
              </View>
            ) : null}
            {answering ? null : (
              <>
                {result?.timedOut ? <EndlessCard seconds={Math.max(1, Math.round(result.ms / 1000))} name={stuckName(codeAtRun, textLanguage)} /> : null}
                {explained && failure ? <BugCard line={failure.line} explained={explained} cantRun={failure.name === 'NotAvailable'} onFix={markedLine ? goToLine : undefined} onAsk={ask} /> : null}
                {failure && result?.lines.length === 0 ? null : <ProgramOutput language={textLanguage} state={state} progress={runner.progress} result={result} notes={notes} limits={languageLimits(program.language, lang)} onSlow={program.language === 'python' && result?.ok && same ? onSlow : undefined} slowing={slowing} />}
                {cured ? <BugGone /> : null}
              </>
            )}
          </>
        )}
      </View>

      <ActionMenu visible={menu !== null} title={menu === 'examples' ? t('tl.code.menu.examples') : menu === 'size' ? t('tl.code.menu.sizeTitle') : program.name} items={menu === 'examples' ? exampleItems : menu === 'size' ? sizeItems : menuItems} onSelect={onMenu} onClose={() => setMenu(null)} />
      <TextPrompt
        visible={renaming}
        title={t('tl.code.renameTitle')}
        initial={program.name}
        onSubmit={(v) => {
          if (v.trim() !== '') rename(program.id, v);
          setRenaming(false);
        }}
        onClose={() => setRenaming(false)}
      />
    </CodePage>
  );
}
