import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, Share, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebViewMessageEvent } from 'react-native-webview';

import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import { loadWebView, WEBVIEW_MISSING } from '@/components/code/webview';
import { ActionMenu, Pill, SymbolBar, TextPrompt, ToolbarButton, type MenuItem } from '@/components/code/parts';
import { useProjectFiles } from '@/components/code/useProjectFiles';
import { EmptyState } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { levelFor } from '@/lib/progress';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useUserStore } from '@/store/user';
import { getExercise } from '@/studytools/code/challenges';
import { symbolKeys } from '@/studytools/code/edit';
import { grammarFor } from '@/studytools/code/languages';
import { explainPrompt, helpPrompt } from '@/studytools/code/ollie';
import { composeWebPage, parseMessage } from '@/studytools/code/runner';
import { MAX_FONT, MIN_FONT, nextExercise, useCodeStore, validFileName, type Project } from '@/studytools/code/store';
import { getTemplate } from '@/studytools/code/templates';
import { recordLab } from '@/studytools/game/store';
import { colors, game } from '@/theme';

type View_ = 'split' | 'live';
interface ConsoleLine {
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

const WIDTHS: { id: string; label: string; px: number | null }[] = [
  { id: '320', label: '320px', px: 320 },
  { id: '375', label: '375px', px: 375 },
  { id: '414', label: '414px', px: 414 },
  { id: 'full', label: 'Full', px: null },
];

const LEVEL_COLOR: Record<ConsoleLine['level'], string> = {
  log: '#e2e8f0',
  info: '#7dd3fc',
  warn: '#fcd34d',
  error: '#ff9aa9',
};

export default function WebPlaygroundRoute() {
  const router = useRouter();
  const { project: id } = useLocalSearchParams<{ project?: string }>();
  const project = useCodeStore((s) => (id ? s.projects[id] : undefined));
  if (!project || project.language !== 'web') {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="web_asset_off"
          title="Project not found"
          body="This web project may have been deleted. Start a new one from the Code Playground."
          action={<TactileButton label="Back to Playground" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code')} />}
        />
      </View>
    );
  }
  return <WebPlayground key={project.id} project={project} />;
}

function WebPlayground({ project }: { project: Project }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const files = useProjectFiles(project.id);
  const editor = useRef<CodeEditorHandle>(null);

  const fontSize = useCodeStore((s) => s.fontSize);
  const setFontSize = useCodeStore((s) => s.setFontSize);
  const renameProject = useCodeStore((s) => s.renameProject);
  const deleteProject = useCodeStore((s) => s.deleteProject);
  const resetExercise = useCodeStore((s) => s.resetExercise);
  const exercisesDone = useCodeStore((s) => s.exercisesDone);
  const markExerciseDone = useCodeStore((s) => s.markExerciseDone);
  const claimChallenge = useCodeStore((s) => s.claimChallenge);

  const exerciseInfo = project.exerciseId ? getExercise(project.exerciseId) : undefined;
  const template = project.templateId ? getTemplate(project.templateId) : undefined;
  const taskDone = exerciseInfo ? exercisesDone.includes(exerciseInfo.exercise.id) : false;

  const [active, setActive] = useState(project.files[0]?.name ?? 'index.html');
  const [view, setView] = useState<View_>('split');
  const [widthIndex, setWidthIndex] = useState(1);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(!!exerciseInfo);
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [loadMs, setLoadMs] = useState<number | null>(null);
  const [checks, setChecks] = useState<boolean[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<'project' | 'file' | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [page, setPage] = useState<{ html: string; warnings: string[] }>(() =>
    composeWebPage(
      project.files.map((f) => ({ name: f.name, content: f.content })),
      [],
    ),
  );
  const WebView = useMemo(() => loadWebView()?.WebView ?? null, []);
  const checkingRef = useRef(false);
  const ranRef = useRef(false);

  const fileNames = project.files.map((f) => f.name);
  const current = fileNames.includes(active) ? active : fileNames[0];
  const code = files.drafts[current] ?? '';
  const grammar = grammarFor('web', current);
  const keys = useMemo(() => symbolKeys('web', grammar), [grammar]);
  const width = WIDTHS[widthIndex];
  const errorCount = lines.filter((l) => l.level === 'error').length;
  const warnCount = lines.filter((l) => l.level === 'warn').length;

  /** Builds the page from the current drafts and loads it again. */
  const refresh = (withChecks: boolean) => {
    const built = composeWebPage(
      project.files.map((f) => ({
        name: f.name,
        content: files.drafts[f.name] ?? f.content,
      })),
      withChecks && exerciseInfo ? (exerciseInfo.exercise.checks ?? []).map((c) => c.js) : [],
    );
    setPage(built);
    setLines([]);
    setLoadMs(null);
    if (withChecks) setChecks(null);
    setRunKey((k) => k + 1);
  };

  const onRun = () => {
    files.flush();
    Keyboard.dismiss();
    haptic.tap();
    ranRef.current = true;
    refresh(false);
  };

  const onCheck = () => {
    if (!exerciseInfo) return;
    files.flush();
    Keyboard.dismiss();
    checkingRef.current = true;
    setChecking(true);
    setTaskOpen(true);
    refresh(true);
  };

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'console') setLines((l) => (l.length >= 300 ? l : [...l, { level: m.level, text: m.text }]));
    else if (m.type === 'pageerror') {
      // The line a page reports counts the whole built page, not one of the student's files, so it is left out.
      setLines((l) => [...l, { level: 'error', text: m.message }]);
    } else if (m.type === 'loaded') {
      setLoadMs(m.ms);
      // Only a run the student asked for counts, not the page opening.
      if (ranRef.current) {
        ranRef.current = false;
        recordLab('run', 'web');
      }
    } else if (m.type === 'checks' && exerciseInfo && checkingRef.current) {
      checkingRef.current = false;
      setChecking(false);
      setChecks(m.results);
      const total = exerciseInfo.exercise.checks?.length ?? 0;
      if (total > 0 && m.results.length === total && m.results.every(Boolean)) {
        haptic.success();
        markExerciseDone(exerciseInfo.exercise.id);
        if (claimChallenge(exerciseInfo.challenge.id)) {
          const before = useUserStore.getState().totalXp;
          useUserStore.getState().grantXp(exerciseInfo.challenge.xp);
          const level = levelFor(useUserStore.getState().totalXp);
          Alert.alert('Challenge complete!', `You finished ${exerciseInfo.challenge.title}. +${exerciseInfo.challenge.xp} XP${level > levelFor(before) ? ` and you reached level ${level}!` : '.'}`);
        }
      } else {
        haptic.error();
      }
    }
  };

  // The first load also needs to pick up what the student typed since the page was opened.
  useEffect(() => {
    return () => files.flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ask = () => {
    files.flush();
    const all = project.files.map((f) => `/* ${f.name} */\n${files.drafts[f.name] ?? f.content}`).join('\n\n');
    if (exerciseInfo && !taskDone) openTutorWith(helpPrompt('HTML/CSS/JavaScript', all, `${exerciseInfo.exercise.title}. ${exerciseInfo.exercise.prompt}`));
    else openTutorWith(explainPrompt('HTML/CSS/JavaScript', all));
  };

  const goNext = () => {
    if (!exerciseInfo) return;
    const { challenge, index } = exerciseInfo;
    const nextId = challenge.exercises[index + 1]?.id ?? nextExercise(challenge.id, exercisesDone);
    if (!nextId || nextId === exerciseInfo.exercise.id) {
      router.replace('/study-tools/code');
      return;
    }
    const projectId = useCodeStore.getState().openExercise(nextId);
    if (projectId)
      router.replace({
        pathname: '/study-tools/web-playground',
        params: { project: projectId },
      });
  };

  const menuItems: MenuItem[] = [
    { id: 'rename-project', label: 'Rename project', icon: 'edit' },
    {
      id: 'rename-file',
      label: `Rename ${current}`,
      icon: 'drive_file_rename_outline',
    },
    { id: 'copy', label: `Copy ${current}`, icon: 'content_copy' },
    { id: 'share', label: 'Share all files', icon: 'ios_share' },
    ...(exerciseInfo || template
      ? [
          {
            id: 'reset',
            label: exerciseInfo ? 'Reset to the starter code' : 'Reset to the template',
            icon: 'restart_alt',
          },
        ]
      : []),
    {
      id: 'delete',
      label: 'Delete project',
      icon: 'delete',
      destructive: true,
    },
  ];

  const onMenu = async (id: string) => {
    if (id === 'rename-project') {
      setRenameError(null);
      setRenaming('project');
    } else if (id === 'rename-file') {
      setRenameError(null);
      setRenaming('file');
    } else if (id === 'copy') {
      await Clipboard.setStringAsync(code);
      haptic.success();
    } else if (id === 'share') {
      const all = project.files.map((f) => `<!-- ${f.name} -->\n${files.drafts[f.name] ?? f.content}`).join('\n\n');
      await Share.share({ message: all, title: project.name }).catch(() => {});
    } else if (id === 'reset') {
      Alert.alert('Reset all files?', 'Every file in this project goes back to how it started. You can undo this in each file.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            const source = exerciseInfo?.exercise.starter ?? template?.files ?? [];
            const next: Record<string, string> = {};
            source.forEach((f) => {
              if (fileNames.includes(f.name)) next[f.name] = f.content;
            });
            files.replaceAll(next);
            if (exerciseInfo) resetExercise(project.id);
            setChecks(null);
          },
        },
      ]);
    } else if (id === 'delete') {
      Alert.alert('Delete this project?', 'All of its files will be removed from this phone. This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteProject(project.id);
            router.replace('/study-tools/code');
          },
        },
      ]);
    }
  };

  const submitRename = (value: string) => {
    const v = value.trim();
    if (renaming === 'project') {
      if (v === '') {
        setRenameError('Give the project a name.');
        return;
      }
      renameProject(project.id, v);
      setRenaming(null);
    } else if (renaming === 'file') {
      if (!validFileName(v)) {
        setRenameError('Use letters, numbers, dots, dashes and underscores (up to 40).');
        return;
      }
      const from = current;
      if (!files.rename(from, v)) {
        setRenameError('A file with that name already exists.');
        return;
      }
      setActive(v);
      setRenaming(null);
    }
  };

  const checkRows = exerciseInfo?.exercise.checks ?? [];
  const passed = checks ? checks.filter(Boolean).length : 0;
  const showCode = view === 'split' && keyboard >= 0;
  const keyboardOpen = keyboard > 0;

  return (
    <View
      className="flex-1 bg-surface"
      style={{
        paddingTop: insets.top,
        paddingBottom: keyboardOpen ? keyboard : insets.bottom,
      }}
    >
      {/* Header */}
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
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            {exerciseInfo ? `${exerciseInfo.challenge.title} · ${exerciseInfo.index + 1}/${exerciseInfo.challenge.exercises.length}` : 'Web Playground'}
          </Text>
          <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header">
            {project.name}
          </Text>
        </View>
        <ToolbarButton icon="refresh" label="Reload the preview" onPress={onRun} />
        <ToolbarButton
          icon={view === 'live' ? 'code' : 'fullscreen'}
          label={view === 'live' ? 'Show the code' : 'Full-screen preview'}
          active={view === 'live'}
          onPress={() => setView((v) => (v === 'live' ? 'split' : 'live'))}
        />
        <ToolbarButton icon="more_vert" label="More options" onPress={() => setMenu(true)} />
      </View>

      {/* Status strip */}
      <View className="flex-row items-center gap-space-xs px-gutter pb-2">
        <Pill
          label={files.saved ? 'Saved' : 'Saving...'}
          icon={files.saved ? 'check_circle' : 'sync'}
          bg={colors['surface-container-low']}
          fg={files.saved ? game['mint-edge'] : colors['on-surface-variant']}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Preview width ${width.label}. Change`}
          onPress={() => setWidthIndex((i) => (i + 1) % WIDTHS.length)}
          className="flex-row items-center gap-1 rounded-full px-2.5"
          style={{ height: 30, backgroundColor: colors['surface-container'] }}
        >
          <Icon name="devices" size={14} color={colors['on-surface-variant']} />
          <Text variant="label-sm" weight="800" className="text-on-surface-variant">
            {width.label}
          </Text>
        </Pressable>
        <View className="flex-1" />
        <Text variant="label-sm" weight="700" className="text-on-surface-variant">
          {loadMs !== null ? `Loaded in ${loadMs} ms` : 'Loading...'}
        </Text>
      </View>

      {/* File tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          gap: 8,
          paddingHorizontal: 16,
          paddingBottom: 8,
        }}
        style={{ flexGrow: 0 }}
      >
        {fileNames.map((n) => {
          const g = grammarFor('web', n);
          const selected = view === 'split' && n === current;
          const mark = g === 'html' ? '<>' : g === 'css' ? '#' : 'JS';
          return (
            <Pressable
              key={n}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                haptic.select();
                setActive(n);
                setView('split');
              }}
              className="flex-row items-center gap-1.5 rounded-xl px-3"
              style={{
                height: 40,
                backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'],
                boxShadow: selected ? undefined : `0 2px 0 0 ${colors['outline-variant']}`,
              }}
            >
              <Text
                variant="label-md"
                weight="900"
                style={{
                  color: selected ? colors['on-primary'] : g === 'js' ? game['orange-edge'] : colors.primary,
                }}
              >
                {mark}
              </Text>
              <Text
                variant="label-md"
                weight="800"
                style={{
                  color: selected ? colors['on-primary'] : colors['on-surface'],
                }}
              >
                {n}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: view === 'live' }}
          onPress={() => {
            haptic.select();
            setView('live');
          }}
          className="flex-row items-center gap-1.5 rounded-xl px-3"
          style={{
            height: 40,
            backgroundColor: view === 'live' ? colors['primary-container'] : colors['surface-container-lowest'],
            boxShadow: view === 'live' ? undefined : `0 2px 0 0 ${colors['outline-variant']}`,
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: '#22c55e',
            }}
          />
          <Text
            variant="label-md"
            weight="800"
            style={{
              color: view === 'live' ? colors['on-primary'] : colors['on-surface'],
            }}
          >
            Live
          </Text>
        </Pressable>
      </ScrollView>

      {/* Task (practice exercises) */}
      {exerciseInfo ? (
        <View className="mx-gutter mb-2 rounded-2xl" style={{ backgroundColor: colors['primary-fixed'] }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: taskOpen }} onPress={() => setTaskOpen((v) => !v)} className="min-h-[44px] flex-row items-center gap-2 px-3">
            <Icon name={taskDone ? 'check_circle' : 'assignment'} size={20} color={taskDone ? game['mint-edge'] : colors.primary} />
            <Text variant="label-lg" weight="900" className="flex-1" numberOfLines={1} style={{ color: colors['on-primary-fixed'] }}>
              {exerciseInfo.exercise.title}
            </Text>
            {checks ? (
              <Text
                variant="label-md"
                weight="900"
                style={{
                  color: passed === checkRows.length ? game['mint-edge'] : colors.error,
                }}
              >
                {passed}/{checkRows.length}
              </Text>
            ) : null}
            <Icon name={taskOpen ? 'expand_less' : 'expand_more'} size={22} color={colors['on-primary-fixed']} />
          </Pressable>
          {taskOpen ? (
            <View className="gap-1.5 px-3 pb-3">
              <Text variant="body-sm" style={{ color: colors['on-primary-fixed'] }}>
                {exerciseInfo.exercise.prompt}
              </Text>
              <Text variant="label-sm" weight="700" style={{ color: colors['on-primary-fixed-variant'] }}>
                Hint: {exerciseInfo.exercise.hint}
              </Text>
              {checkRows.map((c, i) => (
                <View key={c.name} className="flex-row items-center gap-2">
                  <Icon name={checks ? (checks[i] ? 'check_circle' : 'cancel') : 'radio_button_unchecked'} size={18} color={checks ? (checks[i] ? game['mint-edge'] : colors.error) : colors.outline} />
                  <Text variant="body-sm" weight="700" className="flex-1" style={{ color: colors['on-primary-fixed'] }}>
                    {c.name}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Preview */}
      {!keyboardOpen || view === 'live' ? (
        <View
          style={{
            flex: view === 'live' ? 1 : 0,
            height: view === 'live' ? undefined : 230,
            marginHorizontal: 16,
            marginBottom: 8,
          }}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: '#0f1220',
              borderRadius: 16,
              padding: 6,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                flex: 1,
                width: width.px ?? '100%',
                maxWidth: '100%',
                backgroundColor: '#ffffff',
                borderRadius: 10,
                overflow: 'hidden',
              }}
            >
              {WebView ? (
                <WebView
                  key={runKey}
                  originWhitelist={['*']}
                  source={{ html: page.html }}
                  onMessage={onMessage}
                  javaScriptEnabled
                  domStorageEnabled
                  incognito
                  sharedCookiesEnabled={false}
                  setSupportMultipleWindows={false}
                  javaScriptCanOpenWindowsAutomatically={false}
                  allowsLinkPreview={false}
                  onShouldStartLoadWithRequest={(req) => req.url === 'about:blank' || req.url.startsWith('data:') || req.url.startsWith('blob:')}
                  style={{ flex: 1, backgroundColor: '#ffffff' }}
                  accessibilityLabel="Web page preview"
                />
              ) : (
                <View className="flex-1 items-center justify-center p-4">
                  <Text variant="body-sm" weight="700" className="text-center" style={{ color: '#1b1b2f' }}>
                    {WEBVIEW_MISSING}
                  </Text>
                </View>
              )}
            </View>
          </View>
          {page.warnings.length > 0 ? (
            <View className="mt-1 rounded-xl px-3 py-2" style={{ backgroundColor: 'rgba(255,201,60,0.3)' }}>
              <Text variant="label-sm" weight="700" style={{ color: game.ink }}>
                {page.warnings[0]}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Editor */}
      {showCode ? (
        <View className="flex-1" style={{ minHeight: keyboardOpen ? 120 : 140 }}>
          <View className="flex-row items-center gap-1.5 px-gutter pb-1.5">
            <ToolbarButton icon="undo" label="Undo" disabled={!files.canUndo(current)} onPress={() => files.undo(current)} />
            <ToolbarButton icon="redo" label="Redo" disabled={!files.canRedo(current)} onPress={() => files.redo(current)} />
            <View
              className="flex-row items-center rounded-xl"
              style={{
                backgroundColor: colors['surface-container'],
                height: 36,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Smaller text"
                disabled={fontSize <= MIN_FONT}
                onPress={() => setFontSize(fontSize - 1)}
                style={{
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: fontSize <= MIN_FONT ? 0.4 : 1,
                }}
              >
                <Text variant="label-md" weight="800" className="text-on-surface-variant">
                  A-
                </Text>
              </Pressable>
              <View
                style={{
                  width: 1,
                  height: 14,
                  backgroundColor: colors['outline-variant'],
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Larger text"
                disabled={fontSize >= MAX_FONT}
                onPress={() => setFontSize(fontSize + 1)}
                style={{
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: fontSize >= MAX_FONT ? 0.4 : 1,
                }}
              >
                <Text variant="label-md" weight="800" className="text-on-surface-variant">
                  A+
                </Text>
              </Pressable>
            </View>
            <View className="flex-1" />
            <Text variant="label-sm" weight="700" className="text-on-surface-variant" numberOfLines={1}>
              {current} · UTF-8
            </Text>
          </View>
          <CodeEditor ref={editor} value={code} onChangeText={(t) => files.edit(current, t)} grammar={grammar} fontSize={fontSize} accessibilityLabel={`Code editor, ${current}`} />
          <SymbolBar keys={keys} onKey={(k) => editor.current?.insert(k)} />
        </View>
      ) : (
        <View className="flex-1" />
      )}

      {/* Console */}
      {!keyboardOpen ? (
        <View
          style={{
            backgroundColor: '#0b0d16',
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: consoleOpen }}
            accessibilityLabel="Console"
            onPress={() => setConsoleOpen((v) => !v)}
            className="min-h-[44px] flex-row items-center justify-between px-4"
          >
            <View className="flex-row items-center gap-2">
              <Icon name="terminal" size={18} color="#94a3b8" />
              <RNText style={{ color: '#cbd5e1', fontWeight: '800', fontSize: 13 }}>Console</RNText>
            </View>
            <View className="flex-row items-center gap-3">
              <RNText
                style={{
                  color: errorCount > 0 ? '#ff9aa9' : '#4ade80',
                  fontFamily: MONO,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {errorCount} {errorCount === 1 ? 'error' : 'errors'} · {warnCount} {warnCount === 1 ? 'warning' : 'warnings'}
              </RNText>
              <Icon name={consoleOpen ? 'expand_more' : 'expand_less'} size={20} color="#94a3b8" />
            </View>
          </Pressable>
          {consoleOpen ? (
            <ScrollView style={{ maxHeight: 150 }} contentContainerStyle={{ padding: 12, paddingTop: 0, gap: 3 }}>
              {lines.length === 0 ? (
                <RNText style={{ color: '#64748b', fontFamily: MONO, fontSize: 12 }}>Nothing logged yet. console.log() in script.js shows up here.</RNText>
              ) : (
                lines.map((l, i) => (
                  <RNText
                    key={i}
                    selectable
                    style={{
                      color: LEVEL_COLOR[l.level],
                      fontFamily: MONO,
                      fontSize: 12,
                      lineHeight: 18,
                    }}
                  >
                    {l.text}
                  </RNText>
                ))
              )}
            </ScrollView>
          ) : null}
        </View>
      ) : null}

      {/* Actions */}
      <View className="flex-row items-center gap-space-sm px-gutter pt-2 pb-2">
        <View style={{ flex: 1 }}>
          <TactileButton label="Console" tone="outline" size="md" leadingIcon="terminal" onPress={() => setConsoleOpen((v) => !v)} />
        </View>
        <View style={{ flex: exerciseInfo ? 1.1 : 1.8 }}>
          <TactileButton label="Run & Refresh" tone={exerciseInfo ? 'soft' : 'success'} size="md" leadingIcon="play_circle" labelWeight="900" onPress={onRun} />
        </View>
        {exerciseInfo ? (
          <View style={{ flex: 1.3 }}>
            {taskDone && checks && passed === checkRows.length ? (
              <TactileButton label="Next" tone="success" size="md" trailingIcon="arrow_forward" labelWeight="900" onPress={goNext} />
            ) : (
              <TactileButton label={checking ? 'Checking...' : 'Check'} tone="success" size="md" leadingIcon="task_alt" labelWeight="900" disabled={checking} onPress={onCheck} />
            )}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Ollie about this page"
          onPress={ask}
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors['tertiary-fixed'],
            boxShadow: `0 3px 0 0 ${colors['outline-variant']}`,
          }}
        >
          <Icon name="smart_toy" size={22} color={colors.tertiary} />
        </Pressable>
      </View>

      <ActionMenu visible={menu} title={project.name} items={menuItems} onSelect={onMenu} onClose={() => setMenu(false)} />
      <TextPrompt
        visible={renaming !== null}
        title={renaming === 'file' ? 'Rename file' : 'Rename project'}
        initial={renaming === 'file' ? current : project.name}
        error={renameError}
        onSubmit={submitRename}
        onClose={() => setRenaming(null)}
      />
    </View>
  );
}
