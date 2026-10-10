import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import type { LanguageId } from '@/studytools/code/languages';
import { hintFor, type RunResult, type TableResult } from '@/studytools/code/runner';

import { MONO } from './CodeEditor';

const PANEL_BG = '#0b0d16';
const PANEL_TOP = '#161a29';
const MONO_TEXT = { fontFamily: MONO, fontSize: 14, lineHeight: 21 } as const;

/** The bottom panel of the editor: a title, a collapse button and whatever the program produced. */
export function ResultPanel({ title, note, open, onToggle, height, children }: { title: string; note?: string; open: boolean; onToggle: () => void; height: number; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: PANEL_BG, height: open ? height : undefined }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${open ? 'Collapse' : 'Expand'}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: PANEL_TOP, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
          <Icon name="terminal" size={18} color="#94a3b8" />
          <RNText style={{ color: '#ffffff', fontWeight: '800', fontSize: 15 }}>{title}</RNText>
          {note ? (
            <RNText numberOfLines={1} style={{ color: '#fcd34d', fontWeight: '700', fontSize: 12, flexShrink: 1 }}>
              {note}
            </RNText>
          ) : null}
        </View>
        <Icon name={open ? 'expand_more' : 'expand_less'} size={22} color="#cbd5e1" />
      </Pressable>
      {open ? <View style={{ flex: 1 }}>{children}</View> : null}
    </View>
  );
}

/** The rows a SELECT returned, as a grid that scrolls sideways when it is wider than the screen. */
function ResultTable({ table }: { table: TableResult }) {
  const widths = table.columns.map((c, i) => Math.min(24, Math.max(c.length, ...table.rows.map((r) => String(r[i] ?? 'NULL').length), 3)));
  const cell = (text: string, width: number, header: boolean, key: string, shaded = false) => (
    <View key={key} style={{ width: width * 9 + 20, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: header ? '#1f2540' : shaded ? '#12162a' : 'transparent' }}>
      <RNText numberOfLines={1} style={{ ...MONO_TEXT, fontSize: 13, color: header ? '#c7d2fe' : text === 'NULL' ? '#64748b' : '#e2e8f0', fontWeight: header ? '800' : '400' }}>
        {text}
      </RNText>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#27304f', backgroundColor: '#161a29' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={{ flexDirection: 'row' }}>{table.columns.map((c, i) => cell(c, widths[i], true, `h${i}`))}</View>
            {table.rows.map((r, ri) => (
              <View key={ri} style={{ flexDirection: 'row' }}>
                {table.columns.map((_, ci) => cell(r[ci] === null || r[ci] === undefined ? 'NULL' : String(r[ci]), widths[ci], false, `${ri}-${ci}`, ri % 2 === 1))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <RNText style={{ color: '#94a3b8', fontSize: 12, fontWeight: '700' }}>
        {table.total} {table.total === 1 ? 'row' : 'rows'}
        {table.truncated ? ` (the first ${table.rows.length} are shown)` : ''}
      </RNText>
    </View>
  );
}

export type Phase = 'idle' | 'preparing' | 'running' | 'done' | 'failed';

/** What a text program printed, or why it did not run, in plain words. */
export function OutputBody({
  language,
  phase,
  message,
  result,
  limits,
  onAsk,
}: {
  language: Exclude<LanguageId, 'web'>;
  phase: Phase;
  /** What the runtime is doing (while preparing) or why it failed. */
  message: string;
  result: RunResult | null;
  /** What this language cannot do, shown while nothing has run yet. */
  limits?: string;
  onAsk: () => void;
}) {
  const printWord = language === 'python' ? 'print(...)' : language === 'javascript' ? 'console.log(...)' : language === 'c' ? 'printf(...)' : language === 'sql' ? 'SELECT ...' : 'cout << ...';
  let body: ReactNode;

  if (phase === 'preparing') {
    body = (
      <View style={{ gap: 6 }}>
        <RNText style={{ ...MONO_TEXT, color: '#e2e8f0' }}>{language === 'python' ? 'Getting Python ready...' : language === 'c' || language === 'cpp' ? 'Getting the C runner ready...' : language === 'sql' ? 'Getting SQL ready...' : 'Getting ready...'}</RNText>
        {message ? <RNText style={{ color: '#94a3b8', fontSize: 13, lineHeight: 19 }}>{message}</RNText> : null}
      </View>
    );
  } else if (phase === 'running') {
    body = <RNText style={{ ...MONO_TEXT, color: '#94a3b8' }}>Running...</RNText>;
  } else if (phase === 'failed') {
    body = <RNText style={{ color: '#ff9aa9', fontSize: 14, lineHeight: 20 }}>{message || 'The program could not start. Check your internet connection and press Run again.'}</RNText>;
  } else if (!result) {
    body = (
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
        <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel="Ollie" />
        <RNText style={{ color: '#e2e8f0', fontSize: 15, fontWeight: '800' }}>Ready when you are</RNText>
        <RNText style={{ color: '#94a3b8', fontSize: 14, lineHeight: 20, textAlign: 'center' }}>Press Run to see what your program prints here.</RNText>
        {limits ? <RNText style={{ color: '#fcd34d', fontSize: 12, lineHeight: 17, textAlign: 'center' }}>{limits}</RNText> : null}
      </View>
    );
  } else {
    const hint = hintFor(result.error, language);
    body = (
      <View style={{ gap: 10 }}>
        {(result.tables ?? []).map((t, i) => (
          <ResultTable key={i} table={t} />
        ))}
        {result.lines.length > 0 ? (
          <View style={{ backgroundColor: '#161a29', borderRadius: 12, padding: 12, gap: 1 }}>
            {result.lines.map((l, i) => (
              <RNText key={i} selectable style={{ ...MONO_TEXT, color: l.stream === 'err' ? '#ff9aa9' : '#86efac' }}>
                {l.text === '' ? ' ' : l.text}
              </RNText>
            ))}
          </View>
        ) : !result.error && (result.tables ?? []).length === 0 ? (
          <RNText style={{ color: '#94a3b8', fontSize: 14, lineHeight: 20 }}>{language === 'sql' ? 'Your statements ran. A SELECT shows its rows here.' : `Your program ran, but it did not print anything. Use ${printWord} to show something here.`}</RNText>
        ) : null}

        {result.error ? (
          <View style={{ backgroundColor: 'rgba(255,123,143,0.12)', borderRadius: 12, padding: 12, gap: 6 }}>
            <RNText style={{ color: '#ff9aa9', fontWeight: '900', fontSize: 15 }}>Something went wrong{result.error.line ? ` on line ${result.error.line}` : ''}</RNText>
            <RNText selectable style={{ ...MONO_TEXT, fontSize: 13, color: '#fecdd3' }}>
              {result.error.name}: {result.error.message}
            </RNText>
            {hint ? <RNText style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 20 }}>{hint}</RNText> : null}
            <Pressable accessibilityRole="button" onPress={onAsk} style={{ alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }}>
              <RNText style={{ color: '#a5b4fc', fontWeight: '800', fontSize: 14 }}>Ask Ollie to help</RNText>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check_circle" size={18} color="#4ade80" />
            <RNText style={{ color: '#4ade80', fontWeight: '700', fontSize: 13 }}>Finished in {(result.ms / 1000).toFixed(2)} seconds</RNText>
          </View>
        )}
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {body}
    </ScrollView>
  );
}

/** The answers a program asks for with input() / prompt(), one per line. Only shown when the code asks. */
export function InputBox({ language, value, onChange }: { language: LanguageId; value: string; onChange: (text: string) => void }) {
  const word = language === 'python' ? 'input()' : language === 'javascript' ? 'prompt()' : language === 'c' ? 'scanf()' : 'cin';
  return (
    <View style={{ backgroundColor: '#161a29', paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
      <RNText style={{ color: '#fcd34d', fontWeight: '800', fontSize: 13 }}>Your program asks a question with {word}</RNText>
      <RNText style={{ color: '#94a3b8', fontSize: 12, lineHeight: 17 }}>Type your answers here, one on each line, in the order it asks.</RNText>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        placeholder="Type your answers here"
        placeholderTextColor="#475569"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel="Answers for the program"
        style={{ ...MONO_TEXT, minHeight: 44, maxHeight: 96, color: '#e2e8f0', backgroundColor: '#0b0d16', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, textAlignVertical: 'top' }}
      />
    </View>
  );
}
