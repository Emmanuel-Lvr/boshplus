import { Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { describeError, hintFor, type RunError, type RunResult } from '@/studytools/code/runner';
import { colors, game } from '@/theme';

import { MONO } from './CodeEditor';

export type PanelTab = 'task' | 'output' | 'errors' | 'stdin' | 'tests';

export interface TestRow {
  name: string;
  pass: boolean;
  /** For a failed output test: what was expected and what the program printed. */
  expected?: string;
  got?: string;
  /** For a program that crashed during the test. */
  error?: string;
}

export interface TaskInfo {
  title: string;
  prompt: string;
  hint: string;
  index: number;
  total: number;
  done: boolean;
}

export interface OutputPanelProps {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  open: boolean;
  onToggle: () => void;
  height: number;
  language: 'python' | 'javascript';
  languageName: string;
  fileName: string;
  /** The runtime's own version string ("3.11.3"), once known. */
  version?: string;
  runtimeStatus: 'starting' | 'ready' | 'running' | 'failed';
  runtimeMessage: string;
  result: RunResult | null;
  stdin: string;
  onStdin: (text: string) => void;
  tests: TestRow[] | null;
  testsRunning: boolean;
  task?: TaskInfo;
  /** XP the last run paid. */
  xpGain: { xp: number; level: number } | null;
  /** The language cannot run code: say so instead of an empty console. */
  editorOnly?: boolean;
  onAsk: (kind: 'explain' | 'error') => void;
}

const MONO_TEXT = { fontFamily: MONO, fontSize: 13, lineHeight: 20 } as const;
const PANEL_BG = '#0b0d16';
const PANEL_TOP = '#161a29';

function TabButton({ label, active, onPress, badge, tone }: { label: string; active: boolean; onPress: () => void; badge?: string; tone?: 'good' | 'bad' }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: active ? '#ffffff' : 'transparent' }}
    >
      <RNText style={{ fontWeight: '800', fontSize: 13, color: active ? '#11131c' : '#94a3b8' }}>{label}</RNText>
      {badge ? <RNText style={{ fontWeight: '800', fontSize: 12, color: tone === 'good' ? '#4ade80' : tone === 'bad' ? '#ff7b8f' : active ? '#475569' : '#64748b' }}>{badge}</RNText> : null}
    </Pressable>
  );
}

function Chip({ text, tone }: { text: string; tone: 'good' | 'bad' | 'plain' }) {
  const bg = tone === 'good' ? 'rgba(74,222,128,0.16)' : tone === 'bad' ? 'rgba(255,123,143,0.16)' : 'rgba(148,163,184,0.16)';
  const fg = tone === 'good' ? '#4ade80' : tone === 'bad' ? '#ff7b8f' : '#cbd5e1';
  return (
    <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
      <RNText style={{ color: fg, fontFamily: MONO, fontSize: 12, fontWeight: '700' }}>{text}</RNText>
    </View>
  );
}

/** Ollie's note under a run: a hint looked up for the error, or a nudge to ask for an explanation. Never pretends to be the AI. */
function OllieNote({ error, language, ok, onAsk }: { error?: RunError; language: 'python' | 'javascript'; ok: boolean; onAsk: (kind: 'explain' | 'error') => void }) {
  const hint = hintFor(error, language);
  const text = error
    ? hint ?? 'Read the error message and the line number it points to, then look at that line first.'
    : ok
      ? 'It ran without errors. Want to be sure you understand every line? Ask Ollie to walk you through it.'
      : '';
  if (!text) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 10, backgroundColor: '#1b1f33', borderRadius: 14, padding: 12, marginTop: 10 }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(167,139,250,0.2)', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="school" size={20} color="#c4b5fd" />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <RNText style={{ color: '#c4b5fd', fontWeight: '900', fontSize: 11, letterSpacing: 0.8 }}>{error ? "OLLIE'S TIP" : 'NICE RUN'}</RNText>
        <RNText style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 20 }}>{text}</RNText>
        <Pressable accessibilityRole="button" onPress={() => onAsk(error ? 'error' : 'explain')} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <RNText style={{ color: '#a5b4fc', fontWeight: '800', fontSize: 13 }}>{error ? 'Ask Ollie to explain this error' : 'Ask Ollie to explain'}</RNText>
        </Pressable>
      </View>
    </View>
  );
}

/** The bottom panel of the editor: Output, Errors, STDIN and Tests (and the Task for a practice exercise). */
export function OutputPanel(p: OutputPanelProps) {
  const errors = p.result?.error ? [p.result.error] : [];
  const passed = p.tests?.filter((t) => t.pass).length ?? 0;
  const testBadge = p.tests ? `${passed}/${p.tests.length}` : undefined;
  const header = (
    <View style={{ backgroundColor: PANEL_TOP, borderTopLeftRadius: 20, borderTopRightRadius: 20, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 6, paddingVertical: 6 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 2, alignItems: 'center' }}>
        {p.task ? <TabButton label="Task" active={p.tab === 'task'} onPress={() => p.onTab('task')} badge={p.task.done ? '✓' : undefined} tone="good" /> : null}
        <TabButton label="Output" active={p.tab === 'output'} onPress={() => p.onTab('output')} />
        <TabButton label="Errors" active={p.tab === 'errors'} onPress={() => p.onTab('errors')} badge={`(${errors.length})`} tone={errors.length ? 'bad' : undefined} />
        {!p.editorOnly ? <TabButton label="STDIN" active={p.tab === 'stdin'} onPress={() => p.onTab('stdin')} /> : null}
        {p.task ? <TabButton label="Tests" active={p.tab === 'tests'} onPress={() => p.onTab('tests')} badge={testBadge} tone={p.tests ? (passed === p.tests.length ? 'good' : 'bad') : undefined} /> : null}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={p.open ? 'Collapse the panel' : 'Expand the panel'} onPress={p.onToggle} style={{ width: 40, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b0d16' }}>
        <Icon name={p.open ? 'expand_more' : 'expand_less'} size={22} color="#cbd5e1" />
      </Pressable>
    </View>
  );

  if (!p.open) return <View>{header}</View>;

  const version = p.version ? `${p.languageName.split(' ')[0]} ${p.version}` : p.languageName;
  let body: React.ReactNode = null;

  if (p.tab === 'task' && p.task) {
    body = (
      <View style={{ gap: 8 }}>
        <RNText style={{ color: '#94a3b8', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
          EXERCISE {p.task.index + 1} OF {p.task.total}
          {p.task.done ? '  ·  DONE' : ''}
        </RNText>
        <RNText style={{ color: '#ffffff', fontSize: 17, fontWeight: '800' }}>{p.task.title}</RNText>
        <RNText style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 21 }}>{p.task.prompt}</RNText>
        <RNText style={{ color: '#a5b4fc', fontSize: 13, lineHeight: 19 }}>Hint: {p.task.hint}</RNText>
        <RNText style={{ color: '#94a3b8', fontSize: 12, lineHeight: 17 }}>Press Check answer to run your code against the tests. In tests, the text inside input() is not counted as output.</RNText>
      </View>
    );
  } else if (p.tab === 'stdin') {
    body = (
      <View style={{ gap: 8 }}>
        <RNText style={{ color: '#94a3b8', fontSize: 12, lineHeight: 17 }}>
          {p.language === 'python' ? 'Each line here answers one input() call, top to bottom.' : 'Each line here answers one prompt() call, top to bottom.'}
        </RNText>
        <TextInput
          value={p.stdin}
          onChangeText={p.onStdin}
          multiline
          placeholder={'One answer per line'}
          placeholderTextColor="#475569"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          accessibilityLabel="Program input"
          style={{ ...MONO_TEXT, minHeight: 90, color: '#e2e8f0', backgroundColor: '#161a29', borderRadius: 12, padding: 12, textAlignVertical: 'top' }}
        />
      </View>
    );
  } else if (p.tab === 'tests' && p.task) {
    body = p.testsRunning ? (
      <RNText style={{ ...MONO_TEXT, color: '#94a3b8' }}>Running your code against the tests...</RNText>
    ) : !p.tests ? (
      <RNText style={{ color: '#94a3b8', fontSize: 14, lineHeight: 20 }}>Press Check answer to run the tests.</RNText>
    ) : (
      <View style={{ gap: 8 }}>
        {p.tests.map((t, i) => (
          <View key={i} style={{ backgroundColor: '#161a29', borderRadius: 12, padding: 10, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name={t.pass ? 'check_circle' : 'cancel'} size={20} color={t.pass ? '#4ade80' : '#ff7b8f'} />
              <RNText style={{ flex: 1, color: '#e2e8f0', fontWeight: '700', fontSize: 14 }}>{t.name}</RNText>
            </View>
            {!t.pass && t.error ? <RNText style={{ ...MONO_TEXT, color: '#ff9aa9', fontSize: 12 }}>{t.error}</RNText> : null}
            {!t.pass && t.expected !== undefined ? (
              <View style={{ gap: 2 }}>
                <RNText style={{ ...MONO_TEXT, color: '#94a3b8', fontSize: 12 }}>Expected: {JSON.stringify(t.expected)}</RNText>
                <RNText style={{ ...MONO_TEXT, color: '#ff9aa9', fontSize: 12 }}>You printed: {JSON.stringify(t.got ?? '')}</RNText>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    );
  } else if (p.tab === 'errors') {
    body =
      errors.length === 0 ? (
        <RNText style={{ color: '#94a3b8', fontSize: 14 }}>{p.result ? 'No errors in the last run.' : 'Run your code to see errors here.'}</RNText>
      ) : (
        <View>
          {errors.map((e, i) => (
            <View key={i} style={{ backgroundColor: 'rgba(255,123,143,0.1)', borderRadius: 12, padding: 12, gap: 4 }}>
              <RNText style={{ ...MONO_TEXT, color: '#ff9aa9', fontWeight: '800' }}>{e.name}</RNText>
              <RNText style={{ ...MONO_TEXT, color: '#fecdd3' }} selectable>
                {e.message}
              </RNText>
              {e.line ? <RNText style={{ ...MONO_TEXT, color: '#94a3b8', fontSize: 12 }}>on line {e.line}</RNText> : null}
            </View>
          ))}
          <OllieNote error={errors[0]} language={p.language} ok={false} onAsk={p.onAsk} />
        </View>
      );
  } else {
    // Output
    if (p.editorOnly) {
      body = <RNText style={{ color: '#cbd5e1', fontSize: 14, lineHeight: 21 }}>{p.languageName} cannot be run on the phone yet. You can write and practise code here with highlighting, and ask Ollie to explain or check it.</RNText>;
    } else if (p.runtimeStatus === 'failed') {
      body = <RNText style={{ ...MONO_TEXT, color: '#ff9aa9' }}>{p.runtimeMessage}</RNText>;
    } else if (!p.result && p.runtimeStatus === 'starting') {
      body = <RNText style={{ ...MONO_TEXT, color: '#94a3b8' }}>{p.runtimeMessage || 'Starting...'}</RNText>;
    } else if (!p.result && p.runtimeStatus === 'running') {
      body = <RNText style={{ ...MONO_TEXT, color: '#94a3b8' }}>{`>>> Running ${p.fileName} (${version})...`}</RNText>;
    } else if (!p.result) {
      body = <RNText style={{ ...MONO_TEXT, color: '#64748b' }}>Press RUN CODE to see the output here.</RNText>;
    } else {
      const r = p.result;
      const out = r.lines.filter((l) => l.stream === 'out');
      body = (
        <View style={{ gap: 8 }}>
          <RNText style={{ ...MONO_TEXT, color: '#64748b' }}>{`>>> Ran ${p.fileName} (${version})`}</RNText>
          <View style={{ backgroundColor: '#161a29', borderRadius: 12, padding: 12, gap: 2 }}>
            {r.lines.length === 0 ? (
              <RNText style={{ ...MONO_TEXT, color: '#64748b' }}>(no output)</RNText>
            ) : (
              r.lines.map((l, i) => (
                <RNText key={i} selectable style={{ ...MONO_TEXT, color: l.stream === 'err' ? '#ff9aa9' : '#86efac' }}>
                  {l.text === '' ? ' ' : l.text}
                </RNText>
              ))
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Chip text={`Exit: ${r.ok ? 0 : 1}`} tone={r.ok ? 'good' : 'bad'} />
            <RNText style={{ ...MONO_TEXT, fontSize: 12, color: r.ok ? '#4ade80' : '#ff9aa9', flexShrink: 1 }}>
              {r.timedOut ? 'Stopped: took too long' : r.ok ? `Finished in ${(r.ms / 1000).toFixed(2)}s` : `Stopped with an error after ${(r.ms / 1000).toFixed(2)}s`}
            </RNText>
            {out.length > 0 ? <RNText style={{ ...MONO_TEXT, fontSize: 12, color: '#64748b' }}>{out.length} line{out.length === 1 ? '' : 's'}</RNText> : null}
          </View>
          {r.error ? (
            <View style={{ backgroundColor: 'rgba(255,123,143,0.1)', borderRadius: 12, padding: 10 }}>
              <RNText selectable style={{ ...MONO_TEXT, fontSize: 12, color: '#fecdd3' }}>
                {describeError(r.error)}
              </RNText>
            </View>
          ) : null}
          {p.xpGain && p.xpGain.xp > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(255,201,60,0.14)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="bolt" size={18} color={game.yellow} />
                <RNText style={{ color: game.yellow, fontWeight: '800', fontSize: 14 }}>+{p.xpGain.xp} XP earned</RNText>
              </View>
              <RNText style={{ color: game.yellow, fontWeight: '900', fontSize: 12, letterSpacing: 0.6 }}>LEVEL {p.xpGain.level}</RNText>
            </View>
          ) : null}
          <OllieNote error={r.error} language={p.language} ok={r.ok} onAsk={p.onAsk} />
        </View>
      );
    }
  }

  return (
    <View style={{ height: p.height, backgroundColor: PANEL_BG }}>
      {header}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
    </View>
  );
}

export const PANEL_COLORS = { bg: PANEL_BG, top: PANEL_TOP, ink: colors['on-surface'] };
