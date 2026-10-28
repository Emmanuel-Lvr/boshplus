import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, LayoutAnimation, Pressable, ScrollView, Text as RNText, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { CodeEditor, MONO, type CodeEditorHandle } from '@/components/code/CodeEditor';
import { LanguageLogo, SymbolBar } from '@/components/code/parts';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { EmptyState } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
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
import { colors } from '@/theme';

const GOOD = '#16a34a';
const GOOD_BG = 'rgba(34,197,94,0.14)';

/** The route: finds the challenge, or says it is gone. */
export default function ChallengeRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const generated = useChallengeStore((s) => s.generated);
  const challenge = findChallenge(id, generated);
  if (!challenge) {
    return (
      <View className="flex-1 justify-center bg-surface p-gutter">
        <EmptyState
          icon="flag"
          title="Challenge not found"
          body="It may have been renamed. Pick one from the list."
          action={<TactileButton label="See the challenges" tone="soft" size="sm" onPress={() => router.replace('/study-tools/code-challenges')} />}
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
        const store = useChallengeStore.getState();
        if (store.recordSolved(challenge.id)) {
          // The first time only: it pays the Lab, which applies its daily cap.
          const before = useLabStore.getState().lastGain?.id;
          recordLab('solve', challenge.id);
          const after = useLabStore.getState().lastGain;
          setGain(after && after.id !== before ? after.xp : 0);
        } else {
          // Solved before, so no XP, but it still counts as a challenge solved today (for the daily quest).
          recordLab('redo', challenge.id);
          setGain(0);
        }
      } else {
        haptic.error();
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

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: typing ? keyboard : insets.bottom }}>
      {runner.host}

      {/* Header */}
      <View className="flex-row items-center gap-space-xs px-2" style={{ height: 56 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => {
            flush();
            if (router.canGoBack()) router.back();
            else router.replace('/study-tools/code-challenges');
          }}
          className="h-11 w-11 items-center justify-center rounded-xl"
          style={{ backgroundColor: colors['surface-container'] }}
        >
          <Icon name="arrow_back_ios_new" size={20} color={colors['on-surface']} />
        </Pressable>
        <LanguageLogo language={language} size={34} />
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            Level {challenge.level} · {LEVEL_NAME[challenge.level]}
            {challenge.generated ? ' · Made for you' : ''}
          </Text>
          <Text variant="headline-sm" numberOfLines={1} accessibilityRole="header">
            {challenge.title}
          </Text>
        </View>
        {solved ? <Icon name="check_circle" size={26} color={GOOD} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Start again from the starter" onPress={startAgain} className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: colors['surface-container'] }}>
          <Icon name="restart_alt" size={22} color={colors['on-surface']} />
        </Pressable>
      </View>

      <ScrollView
        ref={scroller}
        className="flex-1"
        onContentSizeChange={() => {
          if (!wantScroll.current) return;
          wantScroll.current = false;
          scroller.current?.scrollToEnd({ animated: true });
        }}
        keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
        {/* The task */}
        <View className="gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            {challenge.topic}
          </Text>
          <Text variant="body-md" weight="700" numberOfLines={typing ? 2 : undefined}>
            {challenge.brief}
          </Text>
          {!typing ? (
            <>
              {isSql ? (
                <View className="gap-2">
                  <View className="gap-1 rounded-xl p-2.5" style={{ backgroundColor: '#11131c' }}>
                    <Text variant="label-sm" weight="800" className="uppercase tracking-wider" style={{ color: '#94a3b8' }}>
                      The data
                    </Text>
                    <RNText style={{ fontFamily: MONO, fontSize: 12, lineHeight: 17, color: '#e2e8f0' }}>{(challenge.setup ?? '').replace(/\s+$/, '')}</RNText>
                  </View>
                  <View className="gap-1 rounded-xl p-2.5" style={{ backgroundColor: colors['surface-container-low'] }}>
                    <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                      You should get
                    </Text>
                    <RNText style={{ fontFamily: MONO, fontSize: 13, color: colors['on-surface'] }}>{challenge.tests[0].expected}</RNText>
                  </View>
                </View>
              ) : (
                <View className="gap-1 rounded-xl p-2.5" style={{ backgroundColor: colors['surface-container-low'] }}>
                  <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                    Examples
                  </Text>
                  {examples.map((t) => (
                    <RNText key={testLabel(t)} style={{ fontFamily: MONO, fontSize: 13, color: colors['on-surface'] }}>
                      {[t.before, t.expr ?? `${t.label}: ${t.stdin}`].filter(Boolean).join('  ')}
                      {'  →  '}
                      {t.expected}
                    </RNText>
                  ))}
                </View>
              )}
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: hintOpen }} onPress={() => setHintOpen((v) => !v)} className="min-h-[40px] flex-row items-center gap-1.5">
                <Icon name="lightbulb" size={18} color={colors.tertiary} />
                <Text variant="label-lg" weight="800" style={{ color: colors.tertiary }}>
                  {hintOpen ? 'Hide the hint' : 'Need a hint?'}
                </Text>
              </Pressable>
              {hintOpen ? (
                <Text variant="body-sm" className="text-on-surface-variant">
                  {challenge.hint}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>

        {/* The editor */}
        <View style={{ height: typing ? 220 : 280, borderRadius: 16, overflow: 'hidden' }}>
          <CodeEditor ref={editor} value={code} onChangeText={edit} grammar={grammar} fontSize={TEXT_SIZES[textSize]} accessibilityLabel={`Code editor, ${challenge.title}`} />
        </View>

        {/* What the check found */}
        {!typing ? (
          <>
            {checking ? (
              <View className="gap-1 rounded-2xl p-space-md" style={{ backgroundColor: colors['surface-container'] }}>
                <Text variant="body-lg" weight="800">
                  {runner.status === 'starting' ? runner.message || 'Getting ready...' : `Checking test ${Math.min(progress.done + 1, progress.total)} of ${progress.total}...`}
                </Text>
              </View>
            ) : null}

            {showReport && !checking ? (
              <View className="gap-2.5">
                {report.solved ? (
                  <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: GOOD_BG }}>
                    <Image source={images.celebrate} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityLabel="Ollie cheering" />
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text variant="headline-sm" weight="900" style={{ color: GOOD }}>
                        Solved!
                      </Text>
                      <Text variant="body-sm" className="text-on-surface-variant">
                        All {report.total} tests passed{gain > 0 ? `. +${gain} XP` : ''}.
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View className="rounded-3xl p-space-md" style={{ backgroundColor: colors['error-container'] }}>
                    <Text variant="headline-sm" weight="900" style={{ color: colors['on-error-container'] }}>
                      {report.stoppedEarly ? 'Your code ran for too long' : `${report.passed} of ${report.total} tests passed`}
                    </Text>
                    <Text variant="body-sm" style={{ color: colors['on-error-container'] }}>
                      {report.stoppedEarly ? 'Check for a loop that never ends.' : 'Look at the ones that did not, then change your code and check again.'}
                    </Text>
                  </View>
                )}

                {report.outcomes.map((o) => (
                  <View key={o.label} className="gap-1 rounded-2xl bg-surface-container-lowest p-3" style={{ borderLeftWidth: 4, borderLeftColor: o.passed ? GOOD : colors.error }}>
                    <View className="flex-row items-center gap-1.5">
                      <Icon name={o.passed ? 'check_circle' : 'cancel'} size={18} color={o.passed ? GOOD : colors.error} />
                      <RNText numberOfLines={2} style={{ flex: 1, fontFamily: MONO, fontSize: 13, color: colors['on-surface'], fontWeight: '700' }}>
                        {o.label}
                      </RNText>
                    </View>
                    {!o.passed ? (
                      <>
                        {o.problem ? (
                          <Text variant="body-sm" style={{ color: colors.error }}>
                            {o.problem}
                          </Text>
                        ) : (
                          <Text variant="body-sm" className="text-on-surface-variant">
                            Expected <RNText style={{ fontFamily: MONO, fontWeight: '700' }}>{o.expected.replace(/\n/g, ' ; ')}</RNText>, but your {isSql ? 'query returned' : 'code printed'} <RNText style={{ fontFamily: MONO, fontWeight: '700' }}>{o.got === '' ? 'nothing' : o.got.replace(/\n/g, ' ; ')}</RNText>
                          </Text>
                        )}
                        {o.tip ? (
                          <Text variant="body-sm" className="text-on-surface-variant">
                            {o.tip}
                          </Text>
                        ) : null}
                      </>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {solved && showReport ? (
              <View className="gap-2">
                {next ? <TactileButton label={`Next: ${next.title}`} tone="primary" size="md" leadingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/study-tools/code-challenge', params: { id: next.id } })} /> : null}
                <TactileButton label="All challenges" tone="soft" size="md" onPress={() => router.replace('/study-tools/code-challenges')} />
              </View>
            ) : null}

            {canShowAnswer ? (
              <View className="gap-2 rounded-2xl p-space-md" style={{ backgroundColor: colors['surface-container'] }}>
                <Text variant="body-sm" className="text-on-surface-variant">
                  Stuck after {misses} tries? Look at one way to do it, then close it and write your own.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => setAnswerOpen((v) => !v)} className="min-h-[40px] justify-center">
                  <Text variant="label-lg" weight="800" className="text-primary">
                    {answerOpen ? 'Hide the worked answer' : 'Show a worked answer'}
                  </Text>
                </Pressable>
                {answerOpen ? (
                  <View className="rounded-xl p-3" style={{ backgroundColor: '#11131c' }}>
                    <RNText selectable style={{ fontFamily: MONO, fontSize: 13, color: '#e2e8f0' }}>
                      {challenge.solution.replace(/\s+$/, '')}
                    </RNText>
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {typing ? <SymbolBar keys={keys} onKey={(k) => editor.current?.insert(k)} onUndo={undo} onRedo={redo} canUndo={depth.undo > 0} canRedo={depth.redo > 0} onDone={() => Keyboard.dismiss()} /> : null}

      {/* Ask for help, and check */}
      <View className="flex-row items-center gap-space-sm px-gutter pt-2 pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Ollie for help with this challenge"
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
          <TactileButton label={checking ? 'Checking...' : 'Check my code'} tone="success" size="lg" leadingIcon={checking ? undefined : 'task_alt'} labelWeight="900" disabled={checking} onPress={onCheck} />
        </View>
      </View>
    </View>
  );
}
