import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, LayoutAnimation, Pressable, ScrollView, Share, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import CodeSandbox from '@/components/code/CodeSandbox';
import { ActionMenu, LanguageLogo, SymbolBar, TextPrompt, type MenuItem } from '@/components/code/parts';
import { InputBox, OutputBody, ResultPanel, type Phase } from '@/components/code/ResultPanel';
import { useAutosave } from '@/components/code/useAutosave';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { EmptyState } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { normalizeTyped, symbolKeys } from '@/studytools/code/edit';
import { prepareCpp } from '@/studytools/code/cppCheck';
import { examplesFor, type Example } from '@/studytools/code/examples';
import { asksForInput, fileLabel, getLanguage, grammarFor } from '@/studytools/code/languages';
import { errorPrompt, explainPrompt } from '@/studytools/code/ollie';
import { composeWebPage, parseMessage, PYTHON_DOWNLOAD_MB, type RunResult } from '@/studytools/code/runner';
import { TEXT_SIZES, useCodeStore, type Program, type TextSize } from '@/studytools/code/store';
import { recordLab } from '@/studytools/game/store';
import { colors } from '@/theme';

const SIZE_LABEL: Record<TextSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

interface ConsoleLine {
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

const LINE_COLOR: Record<ConsoleLine['level'], string> = { log: '#e2e8f0', info: '#7dd3fc', warn: '#fcd34d', error: '#ff9aa9' };

/** The route: finds the program, or says it is gone. */
export default function CodeEditorRoute() {
  const router = useRouter();
  const { program: id } = useLocalSearchParams<{ program?: string }>();
  const program = useCodeStore((s) => (id ? s.programs[id] : undefined));
  if (!program) {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="code_off"
          title="Program not found"
          body="It may have been deleted. Start a new one from BoshPlus Codes."
          action={<TactileButton label="Back to BoshPlus Codes" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code')} />}
        />
      </View>
    );
  }
  return <Editor key={program.id} program={program} />;
}

function Editor({ program }: { program: Program }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const language = getLanguage(program.language)!;
  const isWeb = program.language === 'web';

  const setInput = useCodeStore((s) => s.setInput);
  const rename = useCodeStore((s) => s.rename);
  const remove = useCodeStore((s) => s.remove);
  const pythonNoticeSeen = useCodeStore((s) => s.pythonNoticeSeen);
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const textSize = useCodeStore((s) => s.textSize);
  const setTextSize = useCodeStore((s) => s.setTextSize);

  const files = useAutosave(program.id);
  const editor = useRef<CodeEditorHandle>(null);
  const fileNames = program.files.map((f) => f.name);
  const [active, setActive] = useState(fileNames[0]);
  const current = fileNames.includes(active) ? active : fileNames[0];
  const code = files.drafts[current] ?? '';
  const grammar = grammarFor(program.language, current);
  const keys = useMemo(() => symbolKeys(program.language, grammar), [program.language, grammar]);

  // Text languages run in their own engine (Python, JavaScript, or the C / C++ interpreter); a web page is shown in a sandboxed frame.
  const engine = language.engine === 'web' ? 'javascript' : language.engine;
  const wantsEngine = !isWeb && (language.engine !== 'python' || pythonNoticeSeen);
  const runner = useCodeRunner(engine, wantsEngine);

  const [open, setOpen] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  /** What was translated for the interpreter on the last run (shown under the output). */
  const [notes, setNotes] = useState<string[]>([]);
  /** The code the last result belongs to (so a marked line goes away as soon as the code changes). */
  const [codeAtRun, setCodeAtRun] = useState('');
  const [menu, setMenu] = useState<'main' | 'examples' | 'size' | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [area, setArea] = useState(0);
  // Web page: what the frame shows, what it logged, and which text it was built from. The session stamps the page so a page
  // left over from an earlier screen (iOS recycles the web view) is ignored.
  const [pageSession] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const [page, setPage] = useState(() => composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content })), pageSession));
  const [pageKey, setPageKey] = useState(0);
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [builtFrom, setBuiltFrom] = useState(() => program.files.map((f) => files.drafts[f.name] ?? f.content).join('\u0000'));
  const ranRef = useRef(false);

  const draftSignature = fileNames.map((n) => files.drafts[n] ?? '').join('\u0000');
  const needsInput = asksForInput(program.language, code);
  // The line to mark in the editor: the one the last run named, until the student changes that file.
  const markedLine = !isWeb && result?.error?.line && result.error.line <= code.split('\n').length && codeAtRun === code ? result.error.line : null;
  const sourceLine = markedLine ? code.split('\n')[markedLine - 1] : null;
  const showPanel = keyboard === 0;
  const panelHeight = Math.max(150, Math.min(isWeb ? 300 : 300, area - (isWeb ? 220 : 150)));

  const phase: Phase = running ? (runner.status === 'running' ? 'running' : 'preparing') : runner.status === 'failed' ? 'failed' : result ? 'done' : 'idle';
  // Before the first run there is nothing to show but a hint: keep the panel small so the code gets the room.
  const idle = !isWeb && phase === 'idle' && !result;

  const confirmPython = (then: () => void) => {
    if (program.language !== 'python' || pythonNoticeSeen) {
      then();
      return;
    }
    Alert.alert('Download Python?', `Running Python needs a one-time download of about ${PYTHON_DOWNLOAD_MB} MB from the internet. After that it stays on your phone.`, [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Download and run',
        onPress: () => {
          acknowledgePython();
          then();
        },
      },
    ]);
  };

  const refreshPage = () => {
    const built = composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content })), pageSession);
    setPage(built);
    setBuiltFrom(draftSignature);
    setLines([]);
    setPageKey((k) => k + 1);
  };

  const onRun = () => {
    if (running) return;
    // The panel grows to make room for the output: ease it rather than jump.
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    Keyboard.dismiss();
    files.flush();
    setOpen(true);
    if (isWeb) {
      ranRef.current = true;
      refreshPage();
      return;
    }
    // C and C++ run in a small interpreter: new / delete / nullptr are translated for it, and anything it still cannot read
    // is explained in plain words instead of being sent to it.
    const prepared = language.engine === 'cpp' ? prepareCpp(code) : null;
    if (prepared?.problem) {
      setNotes([]);
      setCodeAtRun(code);
      setResult({ ok: false, lines: [], ms: 0, error: { name: 'NotAvailable', message: prepared.problem.message, line: prepared.problem.line } });
      haptic.error();
      return;
    }
    setNotes(prepared?.notes ?? []);
    confirmPython(async () => {
      setResult(null);
      setCodeAtRun(code);
      setRunning(true);
      const res = await runner.run({ code: prepared?.code ?? code, stdin: program.input });
      setRunning(false);
      setResult(res);
      if (res.ok) {
        haptic.success();
        recordLab('run', program.language);
      } else {
        haptic.error();
      }
    });
  };

  // Stable on purpose: Expo hands a function prop to the web side by identity, so it must not change between renders.
  const onPageMessage = useCallback(async (data: string) => {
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
  }, [setLines, pageSession]);

  /** Puts the caret on the line that went wrong (this raises the keyboard and scrolls the line into view). */
  const goToLine = () => {
    if (!markedLine) return;
    const rows = code.split('\n');
    let start = 0;
    for (let i = 0; i < markedLine - 1; i += 1) start += rows[i].length + 1;
    haptic.select();
    editor.current?.select(start, start + rows[markedLine - 1].length);
  };

  const allFilesText = () => program.files.map((f) => `/* ${f.name} */\n${files.drafts[f.name] ?? f.content}`).join('\n\n');
  const ask = () => {
    files.flush();
    const text = isWeb ? allFilesText() : code;
    if (!isWeb && result?.error) openTutorWith(errorPrompt(language.name, text, result.error));
    else openTutorWith(explainPrompt(language.name, text));
  };

  const loadExample = (example: Example) => {
    Alert.alert('Open this example?', 'It replaces the code in this program.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Replace',
        onPress: () => {
          files.load(example.files, example.input);
          setActive(example.files[0].name);
          setResult(null);
          if (isWeb) setPage(composeWebPage(example.files, pageSession));
        },
      },
    ]);
  };

  const menuItems: MenuItem[] = [
    { id: 'rename', label: 'Rename', icon: 'edit' },
    { id: 'examples', label: 'Start from an example', icon: 'auto_awesome' },
    { id: 'size', label: `Text size: ${SIZE_LABEL[textSize]}`, icon: 'format_size' },
    { id: 'paste', label: 'Paste over the code', icon: 'content_paste' },
    { id: 'copy', label: 'Copy the code', icon: 'content_copy' },
    { id: 'share', label: 'Share the code', icon: 'ios_share' },
    { id: 'delete', label: 'Delete this program', icon: 'delete', destructive: true },
  ];
  // Three plain choices with a tick on the current one, instead of a row that cycles when tapped.
  const sizeItems: MenuItem[] = (['small', 'medium', 'large'] as TextSize[]).map((size) => ({
    id: `size:${size}`,
    label: `${SIZE_LABEL[size]}  (${TEXT_SIZES[size]} pt)`,
    icon: size === textSize ? 'check_circle' : 'radio_button_unchecked',
  }));
  const exampleItems: MenuItem[] = examplesFor(program.language).map((e) => ({ id: e.id, label: e.title, icon: 'description' }));

  const onMenu = async (id: string) => {
    if (menu === 'size') {
      setMenu(null);
      const chosen = id.replace('size:', '') as TextSize;
      if (chosen in TEXT_SIZES) setTextSize(chosen);
      return;
    }
    if (menu === 'examples') {
      const e = examplesFor(program.language).find((x) => x.id === id);
      setMenu(null);
      if (e) loadExample(e);
      return;
    }
    if (id === 'rename') setRenaming(true);
    else if (id === 'size') setTimeout(() => setMenu('size'), 50);
    else if (id === 'examples') setTimeout(() => setMenu('examples'), 50);
    else if (id === 'paste') {
      const text = normalizeTyped((await Clipboard.getStringAsync().catch(() => '')) ?? '');
      if (text.trim() === '') {
        Alert.alert('Nothing to paste', 'Copy some code first, then choose this again.');
        return;
      }
      Alert.alert('Replace the code?', `${isWeb ? current : 'This program'} will be replaced by what you copied. You can undo it.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          onPress: () => {
            files.edit(current, text);
            setResult(null);
            haptic.success();
          },
        },
      ]);
    } else if (id === 'copy') {
      await Clipboard.setStringAsync(isWeb ? allFilesText() : code);
      haptic.success();
    } else if (id === 'share') await Share.share({ message: isWeb ? allFilesText() : code, title: program.name }).catch(() => {});
    else if (id === 'delete') {
      Alert.alert('Delete this program?', 'It will be removed from this phone.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            remove(program.id);
            router.replace('/study-tools/code');
          },
        },
      ]);
    }
  };

  const stale = isWeb && builtFrom !== draftSignature;

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: keyboard > 0 ? keyboard : insets.bottom }}>
      {runner.host}

      {/* Header: back, name, menu */}
      <View className="flex-row items-center gap-space-xs px-2" style={{ height: 56 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => {
            files.flush();
            if (router.canGoBack()) router.back();
            else router.replace('/study-tools/code');
          }}
          className="h-11 w-11 items-center justify-center rounded-xl"
          style={{ backgroundColor: colors['surface-container'] }}
        >
          <Icon name="arrow_back_ios_new" size={20} color={colors['on-surface']} />
        </Pressable>
        <LanguageLogo language={program.language} size={34} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${program.name}. Rename`} onPress={() => setRenaming(true)} className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            {language.name}
            {files.saved ? ' · Saved' : ' · Saving...'}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header" className="shrink">
              {program.name}
            </Text>
            <Icon name="edit" size={16} color={colors.outline} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMenu('main')} className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: colors['surface-container'] }}>
          <Icon name="more_vert" size={22} color={colors['on-surface']} />
        </Pressable>
      </View>

      {/* A web page has three files: pick which one to edit. */}
      {isWeb ? (
        <View className="flex-row gap-space-xs px-gutter pb-2">
          {fileNames.map((n) => {
            const selected = n === current;
            return (
              <Pressable
                key={n}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${fileLabel(n)} file`}
                onPress={() => {
                  haptic.select();
                  setActive(n);
                }}
                className="flex-1 items-center justify-center rounded-xl"
                style={{ height: 40, backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'], boxShadow: selected ? undefined : `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <Text variant="label-md" weight="800" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
                  {fileLabel(n)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Code, a few symbol keys, and what came out */}
      <View className="flex-1" onLayout={(e) => setArea(Math.round(e.nativeEvent.layout.height))}>
        <View className="flex-1" style={{ minHeight: 120 }}>
          <CodeEditor ref={editor} value={code} onChangeText={(t) => files.edit(current, t)} errorLine={markedLine} grammar={grammar} fontSize={TEXT_SIZES[textSize]} accessibilityLabel={`Code editor, ${current}`} />
        </View>
        {keyboard > 0 ? (
          <SymbolBar
            keys={keys}
            onKey={(k) => editor.current?.insert(k)}
            onUndo={() => files.undo(current)}
            onRedo={() => files.redo(current)}
            canUndo={files.canUndo(current)}
            canRedo={files.canRedo(current)}
            onDone={() => Keyboard.dismiss()}
          />
        ) : null}

        {showPanel ? (
          isWeb ? (
            <ResultPanel title="Your page" icon="web" note={stale ? 'You changed it. Press Run' : undefined} open={open} onToggle={() => setOpen((v) => !v)} height={panelHeight}>
              <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
                <CodeSandbox html={page.html} reload={pageKey} session={pageSession} job={null} onMessage={onPageMessage} dom={{ style: { flex: 1 }, containerStyle: { flex: 1 }, scrollEnabled: true }} />
              </View>
              {lines.length > 0 || page.warnings.length > 0 ? (
                <View style={{ backgroundColor: '#0b0d16' }}>
                  <View style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 12, backgroundColor: '#12162a' }}>
                    <RNText style={{ color: '#cbd5e1', fontWeight: '800', fontSize: 12, letterSpacing: 0.6 }}>
                      CONSOLE
                      {lines.some((l) => l.level === 'error') ? (
                        <RNText style={{ color: '#ff9aa9' }}>{`  ·  ${lines.filter((l) => l.level === 'error').length} ${lines.filter((l) => l.level === 'error').length === 1 ? 'error' : 'errors'}`}</RNText>
                      ) : null}
                    </RNText>
                    <Pressable accessibilityRole="button" accessibilityLabel="Clear the console" onPress={() => setLines([])} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 12 }}>
                      <RNText style={{ color: '#a5b4fc', fontWeight: '800', fontSize: 12 }}>Clear</RNText>
                    </Pressable>
                  </View>
                  <ScrollView style={{ maxHeight: 84 }} contentContainerStyle={{ padding: 10, gap: 2 }}>
                    {page.warnings.map((w) => (
                      <RNText key={w} style={{ color: '#fcd34d', fontFamily: MONO, fontSize: 12 }}>
                        {w}
                      </RNText>
                    ))}
                    {lines.map((l, i) => (
                      <RNText key={i} selectable style={{ color: LINE_COLOR[l.level], fontFamily: MONO, fontSize: 12, lineHeight: 17 }}>
                        {l.level === 'error' ? 'Error: ' : l.level === 'warn' ? 'Warning: ' : ''}
                        {l.text}
                      </RNText>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </ResultPanel>
          ) : (
            <ResultPanel title="Output" open={open} onToggle={() => setOpen((v) => !v)} height={(idle ? Math.min(panelHeight, 150) : panelHeight) + (needsInput ? 110 : 0)}>
              {needsInput ? <InputBox language={program.language} value={program.input} onChange={(t) => setInput(program.id, t)} /> : null}
              <OutputBody language={program.language as 'python' | 'javascript' | 'c' | 'cpp' | 'sql'} phase={phase} message={runner.message} result={result} limits={language.limits} notes={notes} sourceLine={sourceLine} onAsk={ask} onGoToLine={markedLine ? goToLine : undefined} />
            </ResultPanel>
          )
        ) : null}
      </View>

      {/* Two buttons: ask for help, and run */}
      <View className="flex-row items-center gap-space-sm px-gutter pt-2 pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Ollie about this code"
          onPress={ask}
          className="items-center justify-center rounded-2xl"
          style={{ width: 72, height: 52, gap: 1, backgroundColor: colors['tertiary-fixed'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
        >
          <Icon name="psychology" size={24} color={colors.tertiary} />
          <Text variant="label-sm" weight="900" style={{ color: colors['on-tertiary-fixed'], fontSize: 11 }}>
            Ollie
          </Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <TactileButton label={running ? 'Running...' : 'Run'} tone="success" size="lg" leadingIcon={running ? undefined : 'play_arrow'} labelWeight="900" disabled={running} onPress={onRun} />
        </View>
        {running ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Stop the program" onPress={runner.stop} className="items-center justify-center rounded-2xl" style={{ width: 52, height: 52, backgroundColor: colors['error-container'] }}>
            <Icon name="stop" size={24} color={colors.error} />
          </Pressable>
        ) : null}
      </View>

      <ActionMenu
        visible={menu !== null}
        title={menu === 'examples' ? 'Start from an example' : menu === 'size' ? 'Text size' : program.name}
        items={menu === 'examples' ? exampleItems : menu === 'size' ? sizeItems : menuItems}
        onSelect={onMenu}
        onClose={() => setMenu(null)}
      />
      <TextPrompt
        visible={renaming}
        title="Rename program"
        initial={program.name}
        onSubmit={(v) => {
          if (v.trim() !== '') rename(program.id, v);
          setRenaming(false);
        }}
        onClose={() => setRenaming(false)}
      />
    </View>
  );
}
