import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, Share, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import CodeSandbox from '@/components/code/CodeSandbox';
import { ActionMenu, SymbolBar, TextPrompt, type MenuItem } from '@/components/code/parts';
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
import { findUnsupported } from '@/studytools/code/cppCheck';
import { examplesFor, type Example } from '@/studytools/code/examples';
import { asksForInput, fileLabel, getLanguage, grammarFor } from '@/studytools/code/languages';
import { errorPrompt, explainPrompt } from '@/studytools/code/ollie';
import { composeWebPage, parseMessage, PYTHON_DOWNLOAD_MB, type RunResult } from '@/studytools/code/runner';
import { TEXT_SIZES, useCodeStore, type Program, type TextSize } from '@/studytools/code/store';
import { recordLab } from '@/studytools/game/store';
import { colors } from '@/theme';

const NEXT_SIZE: Record<TextSize, TextSize> = { small: 'medium', medium: 'large', large: 'small' };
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
          body="It may have been deleted. Start a new one from the Code Playground."
          action={<TactileButton label="Back to the Playground" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code')} />}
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
  const [menu, setMenu] = useState<'main' | 'examples' | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [area, setArea] = useState(0);
  // Web page: what the frame shows, what it logged, and which text it was built from.
  const [page, setPage] = useState(() => composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content }))));
  const [pageKey, setPageKey] = useState(0);
  const [pageSession] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [builtFrom, setBuiltFrom] = useState(() => program.files.map((f) => files.drafts[f.name] ?? f.content).join('\u0000'));
  const ranRef = useRef(false);

  const draftSignature = fileNames.map((n) => files.drafts[n] ?? '').join('\u0000');
  const needsInput = asksForInput(program.language, code);
  const showPanel = keyboard === 0;
  const panelHeight = Math.max(150, Math.min(isWeb ? 360 : 300, area - 150));

  const phase: Phase = running ? (runner.status === 'running' ? 'running' : 'preparing') : runner.status === 'failed' ? 'failed' : result ? 'done' : 'idle';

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
    const built = composeWebPage(program.files.map((f) => ({ name: f.name, content: files.drafts[f.name] ?? f.content })));
    setPage(built);
    setBuiltFrom(draftSignature);
    setLines([]);
    setPageKey((k) => k + 1);
  };

  const onRun = () => {
    if (running) return;
    Keyboard.dismiss();
    files.flush();
    setOpen(true);
    if (isWeb) {
      ranRef.current = true;
      refreshPage();
      return;
    }
    // C and C++ run in a small interpreter: say plainly when the code uses something it does not have.
    const unsupported = language.engine === 'cpp' ? findUnsupported(code) : null;
    if (unsupported) {
      setResult({ ok: false, lines: [], ms: 0, error: { name: 'NotAvailable', message: unsupported.message, line: unsupported.line } });
      haptic.error();
      return;
    }
    confirmPython(async () => {
      setResult(null);
      setRunning(true);
      const res = await runner.run({ code, stdin: program.input });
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
    if (m.type === 'console') setLines((l) => (l.length >= 200 ? l : [...l, { level: m.level, text: m.text }]));
    else if (m.type === 'pageerror') setLines((l) => [...l, { level: 'error', text: m.message }]);
    else if (m.type === 'loaded' && ranRef.current) {
      ranRef.current = false;
      recordLab('run', 'web');
    }
  }, []);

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
          if (isWeb) setPage(composeWebPage(example.files));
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
  const exampleItems: MenuItem[] = examplesFor(program.language).map((e) => ({ id: e.id, label: e.title, icon: 'description' }));

  const onMenu = async (id: string) => {
    if (menu === 'examples') {
      const e = examplesFor(program.language).find((x) => x.id === id);
      setMenu(null);
      if (e) loadExample(e);
      return;
    }
    if (id === 'rename') setRenaming(true);
    else if (id === 'size') setTextSize(NEXT_SIZE[textSize]);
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
          <CodeEditor ref={editor} value={code} onChangeText={(t) => files.edit(current, t)} grammar={grammar} fontSize={TEXT_SIZES[textSize]} accessibilityLabel={`Code editor, ${current}`} />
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
            <ResultPanel title="Your page" note={stale ? 'You changed it. Press Run' : undefined} open={open} onToggle={() => setOpen((v) => !v)} height={panelHeight}>
              <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
                <CodeSandbox html={page.html} reload={pageKey} session={pageSession} job={null} onMessage={onPageMessage} dom={{ style: { flex: 1 }, containerStyle: { flex: 1 }, scrollEnabled: true }} />
              </View>
              {lines.length > 0 || page.warnings.length > 0 ? (
                <ScrollView style={{ maxHeight: 74, backgroundColor: '#0b0d16' }} contentContainerStyle={{ padding: 10, gap: 2 }}>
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
              ) : null}
            </ResultPanel>
          ) : (
            <ResultPanel title="Output" open={open} onToggle={() => setOpen((v) => !v)} height={panelHeight + (needsInput ? 110 : 0)}>
              {needsInput ? <InputBox language={program.language} value={program.input} onChange={(t) => setInput(program.id, t)} /> : null}
              <OutputBody language={program.language as 'python' | 'javascript' | 'c' | 'cpp' | 'sql'} phase={phase} message={runner.message} result={result} limits={language.limits} onAsk={ask} />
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
          style={{ width: 56, height: 52, backgroundColor: colors['tertiary-fixed'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
        >
          <Icon name="psychology" size={26} color={colors.tertiary} />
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
        title={menu === 'examples' ? 'Start from an example' : program.name}
        items={menu === 'examples' ? exampleItems : menuItems}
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
