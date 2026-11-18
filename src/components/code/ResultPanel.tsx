import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { kp } from '@/components/kit';
import { Icon } from '@/components/ui/Icon';
import { playEvent } from '@/lib/sounds';
import type { LanguageId } from '@/studytools/code/languages';
import { hintFor, type RunResult, type TableResult } from '@/studytools/code/runner';

import { MONO } from './CodeEditor';
import { FONT_SCALE_CAP } from '@/theme';

const MONO_TEXT = { fontFamily: MONO, fontSize: 14, lineHeight: 21 } as const;

/** The bottom panel of the editor: a title, a collapse button and whatever the program produced. */
export function ResultPanel({ title, note, icon = 'terminal', open, onToggle, height, children }: { title: string; note?: string; icon?: string; open: boolean; onToggle: () => void; height: number; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: kp().bg, borderTopWidth: 1.5, borderTopColor: kp().line, height: open ? height : undefined }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${open ? 'Collapse' : 'Expand'}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: kp().bg }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
          <Icon name={icon} size={20} color={kp().mintInk} />
          <RNText style={{ color: kp().text, fontWeight: '800', fontSize: 13 }}>{title}</RNText>
          {note ? (
            <RNText numberOfLines={1} style={{ color: kp().goldInk, fontWeight: '700', fontSize: 12, flexShrink: 1 }}>
              {note}
            </RNText>
          ) : null}
        </View>
        <Icon name={open ? 'expand_more' : 'expand_less'} size={22} color={kp().sub} />
      </Pressable>
      {open ? <View style={{ flex: 1 }}>{children}</View> : null}
    </View>
  );
}

/** Copies what the program printed (a student pastes it into homework or a message). */
function CopyOutput({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Output copied' : 'Copy the output'}
      onPress={async () => {
        await Clipboard.setStringAsync(text);
        playEvent('clipboard.copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 }}
    >
      <Icon name={copied ? 'check' : 'content_copy'} size={16} color={kp().primary} />
      <RNText style={{ color: kp().primary, fontWeight: '800', fontSize: 13 }}>{copied ? 'Copied' : 'Copy'}</RNText>
    </Pressable>
  );
}

/** One quiet line saying how the program was run; tap it for the details. */
function NotesRow({ notes }: { notes: string[] }) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;
  return (
    <View style={{ backgroundColor: kp().goldBg, borderRadius: 10, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 }}>
        <Icon name="info" size={16} color={kp().goldInk} />
        <RNText style={{ flex: 1, color: kp().goldInk, fontSize: 13, fontWeight: '700' }}>How this ran here</RNText>
        <Icon name={open ? 'expand_less' : 'expand_more'} size={20} color={kp().goldInk} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 8 }}>
          {notes.map((n) => (
            <RNText key={n} style={{ color: kp().goldInk, fontSize: 12, lineHeight: 17 }}>
              {n}
            </RNText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The rows a SELECT returned, as a grid that scrolls sideways when it is wider than the screen. */
function ResultTable({ table }: { table: TableResult }) {
  const widths = table.columns.map((c, i) => Math.min(24, Math.max(c.length, ...table.rows.map((r) => String(r[i] ?? 'NULL').length), 3)));
  const cell = (text: string, width: number, header: boolean, key: string, shaded = false) => (
    <View key={key} style={{ width: width * 9 + 20, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: header ? kp().tint : shaded ? kp().halo : 'transparent' }}>
      <RNText numberOfLines={1} style={{ ...MONO_TEXT, fontSize: 13, color: header ? kp().onTint : text === 'NULL' ? kp().mute : kp().text, fontWeight: header ? '800' : '400' }}>
        {text}
      </RNText>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: kp().line, backgroundColor: kp().card }}>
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
      <RNText style={{ color: kp().sub, fontSize: 12, fontWeight: '700' }}>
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
  notes,
  sourceLine,
  onAsk,
  onGoToLine,
}: {
  language: Exclude<LanguageId, 'web'>;
  phase: Phase;
  /** What the runtime is doing (while preparing) or why it failed. */
  message: string;
  result: RunResult | null;
  /** What this language cannot do, shown while nothing has run yet. */
  limits?: string;
  /** What was changed for the interpreter before running (C and C++). */
  notes?: string[];
  /** The text of the line that went wrong, to show with the error. */
  sourceLine?: string | null;
  onAsk: () => void;
  /** Jump to the line that went wrong, so the student can fix it. */
  onGoToLine?: () => void;
}) {
  const printWord = language === 'python' ? 'print(...)' : language === 'javascript' ? 'console.log(...)' : language === 'c' ? 'printf(...)' : language === 'sql' ? 'SELECT ...' : 'cout << ...';
  let body: ReactNode;

  if (phase === 'preparing') {
    body = (
      <View style={{ gap: 6 }}>
        <RNText style={{ ...MONO_TEXT, color: kp().text }}>{language === 'python' ? 'Getting Python ready...' : language === 'c' || language === 'cpp' ? 'Getting the C runner ready...' : language === 'sql' ? 'Getting SQL ready...' : 'Getting ready...'}</RNText>
        {message && !/^Starting/.test(message) ? <RNText style={{ color: kp().sub, fontSize: 13, lineHeight: 19 }}>{message}</RNText> : null}
      </View>
    );
  } else if (phase === 'running') {
    body = <RNText style={{ ...MONO_TEXT, color: kp().sub }}>Running...</RNText>;
  } else if (phase === 'failed') {
    body = <RNText style={{ color: kp().roseInk, fontSize: 14, lineHeight: 20 }}>{message || 'The program could not start. Check your internet connection and press Run again.'}</RNText>;
  } else if (!result) {
    body = (
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityLabel="Ollie" />
          <View style={{ flex: 1 }}>
            <RNText style={{ color: kp().text, fontSize: 15, fontWeight: '800' }}>Ready when you are</RNText>
            <RNText style={{ color: kp().sub, fontSize: 13, lineHeight: 18 }}>Press Run to see what your program prints here.</RNText>
          </View>
        </View>
        {limits ? <RNText style={{ color: kp().goldInk, fontSize: 12, lineHeight: 17 }}>{limits}</RNText> : null}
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
          <View style={{ backgroundColor: kp().card, borderRadius: 18, borderWidth: 1.5, borderColor: kp().line, padding: 12, gap: 1 }}>
            {result.lines.map((l, i) => (
              <RNText key={i} selectable style={{ ...MONO_TEXT, color: l.stream === 'err' ? kp().roseInk : kp().text }}>
                {l.text === '' ? ' ' : l.text}
              </RNText>
            ))}
          </View>
        ) : !result.error && (result.tables ?? []).length === 0 ? (
          <RNText style={{ color: kp().sub, fontSize: 14, lineHeight: 20 }}>{language === 'sql' ? 'Your statements ran. A SELECT shows its rows here.' : `Your program ran, but it did not print anything. Use ${printWord} to show something here.`}</RNText>
        ) : null}

        {result.error ? (
          <View style={{ backgroundColor: kp().roseBg, borderRadius: 12, padding: 12, gap: 6 }}>
            <RNText style={{ color: kp().roseInk, fontWeight: '900', fontSize: 15 }}>Something went wrong{result.error.line ? ` on line ${result.error.line}` : ''}</RNText>
            {sourceLine && sourceLine.trim() !== '' ? (
              <View style={{ backgroundColor: kp().card, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                <RNText numberOfLines={2} style={{ ...MONO_TEXT, fontSize: 12, color: kp().roseInk }}>
                  {sourceLine.trim()}
                </RNText>
              </View>
            ) : null}
            <RNText selectable style={{ ...MONO_TEXT, fontSize: 13, color: kp().roseInk }}>
              {result.error.name === 'NotAvailable' || result.error.name === 'Error' ? '' : `${result.error.name}: `}
              {result.error.message}
            </RNText>
            {hint ? <RNText style={{ color: kp().text, fontSize: 14, lineHeight: 20 }}>{hint}</RNText> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 }}>
              {onGoToLine && result.error.line ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Go to line ${result.error.line}`} onPress={onGoToLine} style={{ minHeight: 40, justifyContent: 'center' }}>
                  <RNText style={{ color: kp().primary, fontWeight: '800', fontSize: 14 }}>Fix line {result.error.line}</RNText>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={onAsk} style={{ minHeight: 40, justifyContent: 'center' }}>
                <RNText style={{ color: kp().primary, fontWeight: '800', fontSize: 14 }}>Ask Ollie to help</RNText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check_circle" size={18} color={kp().mintInk} />
            <RNText style={{ flex: 1, color: kp().mintInk, fontWeight: '700', fontSize: 13 }}>Finished in {(result.ms / 1000).toFixed(2)} seconds</RNText>
            {result.lines.length > 0 ? <CopyOutput text={result.lines.map((l) => l.text).join('\n')} /> : null}
          </View>
        )}
        <NotesRow notes={notes ?? []} />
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
    <View style={{ backgroundColor: kp().card, paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
      <RNText style={{ color: kp().goldInk, fontWeight: '800', fontSize: 13 }}>Your program asks a question with {word}</RNText>
      <RNText style={{ color: kp().sub, fontSize: 12, lineHeight: 17 }}>Type your answers here, one on each line, in the order it asks.</RNText>
      <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        value={value}
        onChangeText={onChange}
        multiline
        placeholder="Type your answers here"
        placeholderTextColor={kp().mute}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel="Answers for the program"
        style={{ ...MONO_TEXT, minHeight: 44, maxHeight: 96, color: kp().text, backgroundColor: kp().bg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, textAlignVertical: 'top' }}
      />
    </View>
  );
}
