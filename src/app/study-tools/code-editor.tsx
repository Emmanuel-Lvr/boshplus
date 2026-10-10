import * as Clipboard from 'expo-clipboard';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, Share, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import { OutputPanel, type PanelTab, type TestRow } from '@/components/code/OutputPanel';
import { ActionMenu, Pill, SymbolBar, TextPrompt, ToolbarButton, type MenuItem } from '@/components/code/parts';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { useProjectFiles } from '@/components/code/useProjectFiles';
import { EmptyState } from '@/components/studytools/parts';
import { TactileButton } from '@/components/ui/TactileButton';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { levelFor } from '@/lib/progress';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useUserStore } from '@/store/user';
import { getExercise, outputMatches } from '@/studytools/code/challenges';
import { findAll, symbolKeys } from '@/studytools/code/edit';
import { getLanguage, grammarFor } from '@/studytools/code/languages';
import { errorPrompt, explainPrompt, helpPrompt } from '@/studytools/code/ollie';
import { describeError, PYTHON_DOWNLOAD_MB, type RunResult } from '@/studytools/code/runner';
import { MAX_FONT, MIN_FONT, nextExercise, useCodeStore, validFileName, type Project } from '@/studytools/code/store';
import { getTemplate } from '@/studytools/code/templates';
import { recordLab } from '@/studytools/game/store';
import { colors, game } from '@/theme';

const shortLanguage = (name: string) => name.replace(/ \(.*\)$/, '');

/** The route: finds the project, and sends a web project to the web playground. */
export default function CodeEditorRoute() {
  const router = useRouter();
  const { project: id } = useLocalSearchParams<{ project?: string }>();
  const project = useCodeStore((s) => (id ? s.projects[id] : undefined));

  if (!project) {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="code_off"
          title="Project not found"
          body="This project may have been deleted. Start a new one from the Code Playground."
          action={<TactileButton label="Back to Playground" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code')} />}
        />
      </View>
    );
  }
  if (project.language === 'web') return <Redirect href={{ pathname: '/study-tools/web-playground', params: { project: project.id } }} />;
  return <CodeEditorScreen key={project.id} project={project} />;
}

function CodeEditorScreen({ project }: { project: Project }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const language = getLanguage(project.language)!;
  const file = project.files[0];
  const grammar = grammarFor(project.language, file.name);
  const exerciseInfo = project.exerciseId ? getExercise(project.exerciseId) : undefined;
  const template = project.templateId ? getTemplate(project.templateId) : undefined;

  const fontSize = useCodeStore((s) => s.fontSize);
  const setFontSize = useCodeStore((s) => s.setFontSize);
  const setStdin = useCodeStore((s) => s.setStdin);
  const renameProject = useCodeStore((s) => s.renameProject);
  const deleteProject = useCodeStore((s) => s.deleteProject);
  const resetExercise = useCodeStore((s) => s.resetExercise);
  const pythonNoticeSeen = useCodeStore((s) => s.pythonNoticeSeen);
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const exercisesDone = useCodeStore((s) => s.exercisesDone);
  const markExerciseDone = useCodeStore((s) => s.markExerciseDone);
  const claimChallenge = useCodeStore((s) => s.claimChallenge);

  const files = useProjectFiles(project.id);
  const code = files.drafts[file.name] ?? '';
  const editor = useRef<CodeEditorHandle>(null);

  // The runtime only starts (and, for Python, only downloads) once the student has said yes.
  const runMode = language.run === 'python' || language.run === 'javascript' ? language.run : null;
  const enabled = runMode === 'javascript' || (runMode === 'python' && pythonNoticeSeen);
  const runner = useCodeRunner(runMode ?? 'javascript', enabled && runMode !== null);

  const [tab, setTab] = useState<PanelTab>(exerciseInfo ? 'task' : 'output');
  const [panelOpen, setPanelOpen] = useState(!!exerciseInfo);
  const [result, setResult] = useState<RunResult | null>(null);
  const [xpGain, setXpGain] = useState<{ xp: number; level: number } | null>(null);
  const [tests, setTests] = useState<TestRow[] | null>(null);
  const [testsRunning, setTestsRunning] = useState(false);
  const [running, setRunning] = useState(false);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<'project' | 'file' | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [matchAt, setMatchAt] = useState(0);
  const [area, setArea] = useState(0);

  const matches = useMemo(() => findAll(code, query), [code, query]);
  const keys = useMemo(() => symbolKeys(project.language, grammar), [project.language, grammar]);
  const taskDone = exerciseInfo ? exercisesDone.includes(exerciseInfo.exercise.id) : false;
  const busy = running || testsRunning;

  // The output panel keeps at least 150 pt of editor above it.
  const panelHeight = Math.max(120, Math.min(300, area - 150 - 44));
  const showPanel = keyboard === 0;

  const confirmPython = (then: () => void) => {
    if (runMode !== 'python' || pythonNoticeSeen) {
      then();
      return;
    }
    Alert.alert(
      'Download Python?',
      `Running Python needs a one-time download of about ${PYTHON_DOWNLOAD_MB} MB from the internet. After that it is kept on your phone. Download it now?`,
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Download and run',
          onPress: () => {
            acknowledgePython();
            then();
          },
        },
      ],
    );
  };

  const showOutput = () => {
    Keyboard.dismiss();
    setPanelOpen(true);
    setTab('output');
  };

  const onRun = () => {
    if (busy) return;
    if (!runMode) {
      showOutput();
      return;
    }
    confirmPython(async () => {
      files.flush();
      showOutput();
      setResult(null);
      setXpGain(null);
      setRunning(true);
      const res = await runner.run({ code, stdin: project.stdin });
      setRunning(false);
      setResult(res);
      if (res.ok) {
        haptic.success();
        const before = useUserStore.getState().totalXp;
        recordLab('run', project.language);
        const after = useUserStore.getState().totalXp;
        if (after > before) setXpGain({ xp: after - before, level: levelFor(after) });
      } else {
        haptic.error();
        if (res.error?.line) setTab('output');
      }
    });
  };

  const onCheck = () => {
    if (busy || !exerciseInfo || !runMode) return;
    const { exercise, challenge } = exerciseInfo;
    confirmPython(async () => {
      files.flush();
      Keyboard.dismiss();
      setPanelOpen(true);
      setTab('tests');
      setTests(null);
      setTestsRunning(true);
      const rows: TestRow[] = [];
      for (const t of exercise.tests ?? []) {
        const r = await runner.run({ code, stdin: t.stdin ?? '', echo: false });
        if (r.error) {
          rows.push({ name: t.name, pass: false, error: describeError(r.error) });
          if (r.timedOut) break;
        } else {
          const got = r.lines.filter((l) => l.stream === 'out').map((l) => l.text).join('\n');
          rows.push({ name: t.name, pass: outputMatches(got, t.expect), expected: t.expect, got });
        }
      }
      setTestsRunning(false);
      setTests(rows);
      const allPass = rows.length > 0 && rows.length === (exercise.tests ?? []).length && rows.every((r) => r.pass);
      if (!allPass) {
        haptic.error();
        return;
      }
      haptic.success();
      markExerciseDone(exercise.id);
      if (claimChallenge(challenge.id)) {
        const before = useUserStore.getState().totalXp;
        useUserStore.getState().grantXp(challenge.xp);
        const level = levelFor(useUserStore.getState().totalXp);
        Alert.alert('Challenge complete!', `You finished ${challenge.title}. +${challenge.xp} XP${level > levelFor(before) ? ` and you reached level ${level}!` : '.'}`);
      }
    });
  };

  const onAsk = (kind: 'explain' | 'error') => {
    files.flush();
    if (kind === 'error' && result?.error) openTutorWith(errorPrompt(language.name, code, result.error));
    else if (exerciseInfo && !taskDone) openTutorWith(helpPrompt(language.name, code, `${exerciseInfo.exercise.title}. ${exerciseInfo.exercise.prompt}`));
    else openTutorWith(explainPrompt(language.name, code));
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
    if (projectId) router.replace({ pathname: '/study-tools/code-editor', params: { project: projectId } });
    else Alert.alert('Too many projects', 'Delete a project from the Playground to make room.');
  };

  const menuItems: MenuItem[] = [
    { id: 'rename-project', label: 'Rename project', icon: 'edit' },
    { id: 'rename-file', label: 'Rename file', icon: 'drive_file_rename_outline' },
    { id: 'copy', label: 'Copy code', icon: 'content_copy' },
    { id: 'share', label: 'Share code', icon: 'ios_share' },
    ...(exerciseInfo ? [{ id: 'reset', label: 'Reset to the starter code', icon: 'restart_alt' }] : template ? [{ id: 'reset', label: 'Reset to the template', icon: 'restart_alt' }] : []),
    { id: 'delete', label: 'Delete project', icon: 'delete', destructive: true },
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
      await Share.share({ message: code, title: file.name }).catch(() => {});
    } else if (id === 'reset') {
      Alert.alert('Reset code?', 'Your current code in this file will be replaced. You can undo this.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            const original = exerciseInfo?.exercise.starter[0]?.content ?? template?.files[0]?.content;
            if (original !== undefined) files.edit(file.name, original);
            if (exerciseInfo) resetExercise(project.id);
          },
        },
      ]);
    } else if (id === 'delete') {
      Alert.alert('Delete this project?', 'The code in it will be removed from this phone. This cannot be undone.', [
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
      if (!files.rename(file.name, v)) {
        setRenameError('A file with that name already exists.');
        return;
      }
      setRenaming(null);
    }
  };

  // Walking through the matches puts the caret on each one.
  const gotoMatch = (n: number) => {
    if (matches.length === 0) return;
    const i = ((n % matches.length) + matches.length) % matches.length;
    setMatchAt(i);
    editor.current?.select(matches[i], matches[i] + query.length);
  };

  const saveLabel = files.saved ? 'Saved' : 'Saving...';

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: keyboard > 0 ? keyboard : insets.bottom }}>
      {runner.host}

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
            {exerciseInfo ? `${exerciseInfo.challenge.title} · ${exerciseInfo.index + 1}/${exerciseInfo.challenge.exercises.length}` : 'Code Playground'}
          </Text>
          <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header">
            {project.name}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More options"
          onPress={() => setMenu(true)}
          className="h-11 w-11 items-center justify-center rounded-xl"
          style={{ backgroundColor: colors['surface-container'] }}
        >
          <Icon name="more_vert" size={22} color={colors['on-surface']} />
        </Pressable>
      </View>

      {/* File, language, save state */}
      <View className="flex-row items-center gap-space-xs px-gutter pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`File ${file.name}. Rename`}
          onPress={() => {
            setRenameError(null);
            setRenaming('file');
          }}
          className="flex-row items-center gap-1.5 rounded-xl px-3"
          style={{ height: 36, backgroundColor: colors['surface-container-high'] }}
        >
          <Icon name="description" size={16} color={colors.primary} />
          <Text variant="label-md" weight="800" numberOfLines={1} style={{ maxWidth: 150 }}>
            {file.name}
          </Text>
          <Icon name="edit" size={14} color={colors.outline} />
        </Pressable>
        <Pill label={runner.version && runMode === 'python' ? `Python ${runner.version}` : shortLanguage(language.name)} bg={colors['surface-container']} fg={colors.primary} />
        <View className="flex-1" />
        <Pill label={saveLabel} bg={colors['surface-container-low']} fg={files.saved ? game['mint-edge'] : colors['on-surface-variant']} icon={files.saved ? 'check_circle' : 'sync'} />
      </View>

      {/* Toolbar */}
      <View className="flex-row items-center gap-1.5 px-gutter pb-2">
        <ToolbarButton icon="undo" label="Undo" disabled={!files.canUndo(file.name)} onPress={() => files.undo(file.name)} />
        <ToolbarButton icon="redo" label="Redo" disabled={!files.canRedo(file.name)} onPress={() => files.redo(file.name)} />
        <ToolbarButton icon="search" label="Find in code" active={findOpen} onPress={() => setFindOpen((v) => !v)} />
        <View className="flex-row items-center rounded-xl" style={{ backgroundColor: colors['surface-container'], height: 36 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Smaller text" disabled={fontSize <= MIN_FONT} onPress={() => setFontSize(fontSize - 1)} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: fontSize <= MIN_FONT ? 0.4 : 1 }}>
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              A-
            </Text>
          </Pressable>
          <View style={{ width: 1, height: 14, backgroundColor: colors['outline-variant'] }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Larger text" disabled={fontSize >= MAX_FONT} onPress={() => setFontSize(fontSize + 1)} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: fontSize >= MAX_FONT ? 0.4 : 1 }}>
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              A+
            </Text>
          </Pressable>
        </View>
        <View className="flex-1" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Ollie about this code"
          onPress={() => onAsk(result?.error ? 'error' : 'explain')}
          className="flex-row items-center gap-1.5 rounded-xl px-2.5"
          style={{ height: 36, backgroundColor: colors['tertiary-fixed'] }}
        >
          <Icon name="psychology" size={18} color={colors.tertiary} />
          <Text variant="label-md" weight="800" style={{ color: colors['on-tertiary-fixed'] }}>
            Ask Ollie
          </Text>
        </Pressable>
      </View>

      {findOpen ? (
        <View className="flex-row items-center gap-1.5 px-gutter pb-2">
          <TextInput
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setMatchAt(0);
            }}
            placeholder="Find in code"
            placeholderTextColor={colors.outline}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => gotoMatch(matchAt + 1)}
            accessibilityLabel="Find in code"
            style={{ flex: 1, height: 36, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors['surface-container'], color: colors['on-surface'], fontFamily: MONO, fontSize: 14 }}
          />
          <Text variant="label-md" weight="800" className="text-on-surface-variant" accessibilityLiveRegion="polite">
            {query === '' ? '' : matches.length === 0 ? 'No match' : `${matchAt + 1}/${matches.length}`}
          </Text>
          <ToolbarButton icon="keyboard_arrow_up" label="Previous match" disabled={matches.length === 0} onPress={() => gotoMatch(matchAt - 1)} />
          <ToolbarButton icon="keyboard_arrow_down" label="Next match" disabled={matches.length === 0} onPress={() => gotoMatch(matchAt + 1)} />
        </View>
      ) : null}

      {/* Editor, symbol keys and the output panel share the middle of the screen. */}
      <View className="flex-1" onLayout={(e) => setArea(Math.round(e.nativeEvent.layout.height))}>
        <View className="flex-1" style={{ minHeight: 120 }}>
          <CodeEditor ref={editor} value={code} onChangeText={(text) => files.edit(file.name, text)} grammar={grammar} fontSize={fontSize} accessibilityLabel={`Code editor, ${file.name}`} />
        </View>
        <SymbolBar keys={keys} onKey={(k) => editor.current?.insert(k)} />
        {showPanel ? (
          <OutputPanel
            tab={tab}
            onTab={setTab}
            open={panelOpen}
            onToggle={() => setPanelOpen((v) => !v)}
            height={panelHeight}
            language={runMode ?? 'javascript'}
            languageName={language.name}
            fileName={file.name}
            version={runner.version}
            runtimeStatus={running ? 'running' : runner.status}
            runtimeMessage={runner.message || (runMode === 'python' && !pythonNoticeSeen ? `Python is downloaded the first time you press RUN CODE (about ${PYTHON_DOWNLOAD_MB} MB).` : '')}
            result={result}
            stdin={project.stdin}
            onStdin={(text) => setStdin(project.id, text)}
            tests={tests}
            testsRunning={testsRunning}
            task={
              exerciseInfo
                ? {
                    title: exerciseInfo.exercise.title,
                    prompt: exerciseInfo.exercise.prompt,
                    hint: exerciseInfo.exercise.hint,
                    index: exerciseInfo.index,
                    total: exerciseInfo.challenge.exercises.length,
                    done: taskDone,
                  }
                : undefined
            }
            xpGain={xpGain}
            editorOnly={!runMode}
            onAsk={onAsk}
          />
        ) : null}
      </View>

      {/* Actions */}
      <View className="flex-row items-center gap-space-sm px-gutter pt-2 pb-2" style={{ backgroundColor: colors.surface }}>
        <View style={{ flex: 1 }}>
          <TactileButton label="Explain" tone="outline" size="md" leadingIcon="smart_toy" onPress={() => onAsk('explain')} />
        </View>
        {exerciseInfo && runMode ? (
          <View style={{ flex: 1.2 }}>
            <TactileButton label={busy ? 'Working...' : 'Run'} tone="soft" size="md" leadingIcon="play_arrow" disabled={busy} onPress={onRun} />
          </View>
        ) : null}
        <View style={{ flex: 1.6 }}>
          {exerciseInfo && runMode ? (
            taskDone && tests?.every((t) => t.pass) ? (
              <TactileButton label="Next exercise" tone="success" size="md" trailingIcon="arrow_forward" labelWeight="900" onPress={goNext} />
            ) : (
              <TactileButton label={testsRunning ? 'Checking...' : 'Check answer'} tone="success" size="md" leadingIcon="task_alt" labelWeight="900" disabled={busy} onPress={onCheck} />
            )
          ) : (
            <TactileButton
              label={busy ? 'RUNNING...' : runMode ? 'RUN CODE' : 'CAN\'T RUN YET'}
              tone="success"
              size="md"
              leadingIcon="play_arrow"
              labelWeight="900"
              disabled={busy || !runMode}
              onPress={onRun}
            />
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={running ? 'Stop the program' : panelOpen ? 'Hide the console' : 'Show the console'}
          onPress={() => (running ? runner.stop() : setPanelOpen((v) => !v))}
          style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: running ? colors['error-container'] : colors['surface-container'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
        >
          <Icon name={running ? 'stop' : 'terminal'} size={22} color={running ? colors.error : colors['on-surface']} />
        </Pressable>
      </View>

      <ActionMenu visible={menu} title={project.name} items={menuItems} onSelect={onMenu} onClose={() => setMenu(false)} />
      <TextPrompt
        visible={renaming !== null}
        title={renaming === 'file' ? 'Rename file' : 'Rename project'}
        initial={renaming === 'file' ? file.name : project.name}
        error={renameError}
        onSubmit={submitRename}
        onClose={() => setRenaming(null)}
      />
    </View>
  );
}
