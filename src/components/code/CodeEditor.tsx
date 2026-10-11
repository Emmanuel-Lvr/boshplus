import { forwardRef, memo, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View, type NativeSyntheticEvent, type TextInputScrollEventData, type TextInputSelectionChangeEventData } from 'react-native';

import { autoIndent, autoPair, autoUnpair, insertAt, lineCount, longestLine, normalizeTyped, type SymbolKey } from '@/studytools/code/edit';
import { tokenize, type TokenKind } from '@/studytools/code/highlight';
import type { Grammar } from '@/studytools/code/languages';

/** The editor stays dark in both themes, like the Stitch design: code is easier to read light-on-dark and the colours match. */
export const EDITOR_BG = '#11131c';
const GUTTER_TEXT = '#566074';
export const PLAIN = '#e2e8f0';
const BAND = 'rgba(148,163,184,0.14)';

export const TOKEN_STYLE: Record<TokenKind, { color: string; fontStyle?: 'italic'; fontWeight?: '700' | '600' }> = {
  plain: { color: PLAIN },
  keyword: { color: '#a78bfa', fontWeight: '700' },
  flow: { color: '#22d3ee', fontWeight: '700' },
  builtin: { color: '#7b93ff', fontWeight: '600' },
  string: { color: '#4ade80' },
  number: { color: '#ff9f43' },
  comment: { color: '#64748b', fontStyle: 'italic' },
  operator: { color: '#22d3ee' },
  tag: { color: '#ff8f6b', fontWeight: '600' },
  attr: { color: '#ffc857' },
};

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' }) as string;
/** Width of one monospace character, as a fraction of the font size (Menlo and Android's monospace are both close to 0.6). */
const CHAR_WIDTH = 0.602;
const PAD_TOP = 8;

export interface CodeEditorHandle {
  /** Types a symbol (or snippet) at the caret, replacing any selection. */
  insert: (key: Pick<SymbolKey, 'insert' | 'back'>) => void;
  /** Moves the caret / selection and scrolls it into view. */
  select: (start: number, end: number) => void;
  focus: () => void;
  blur: () => void;
}

export interface CodeEditorProps {
  value: string;
  onChangeText: (text: string) => void;
  grammar: Grammar;
  fontSize: number;
  /** Do not let the student type (a finished, shared snippet). */
  readOnly?: boolean;
  accessibilityLabel?: string;
  /** A line (1-based) to mark as the one that went wrong. */
  errorLine?: number | null;
}

interface ChromeHandle {
  setScroll: (y: number) => void;
  setCaretLine: (line: number) => void;
}

/** Line numbers and the band under the caret's line. They are separate from the text so scrolling never re-renders the code. */
const Chrome = memo(
  forwardRef<ChromeHandle, { lines: number; lineHeight: number; fontSize: number; gutter: number; errorLine?: number | null }>(function Chrome({ lines, lineHeight, fontSize, gutter, errorLine }, ref) {
    const [scroll, setScroll] = useState(0);
    const [caret, setCaret] = useState(0);
    useImperativeHandle(ref, () => ({ setScroll, setCaretLine: setCaret }), []);
    const numbers = useMemo(() => Array.from({ length: lines }, (_, i) => i + 1).join('\n'), [lines]);
    return (
      <>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: PAD_TOP + caret * lineHeight - scroll, height: lineHeight, backgroundColor: BAND }} />
        {errorLine && errorLine >= 1 && errorLine <= lines ? (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            style={{ position: 'absolute', left: 0, right: 0, top: PAD_TOP + (errorLine - 1) * lineHeight - scroll, height: lineHeight, backgroundColor: 'rgba(255,90,110,0.22)', borderLeftWidth: 3, borderLeftColor: '#ff5a6e' }}
          />
        ) : null}
        <View pointerEvents="none" style={{ width: gutter, overflow: 'hidden' }}>
          <Text
            accessible={false}
            allowFontScaling={false}
            style={{ marginTop: PAD_TOP - scroll, textAlign: 'right', paddingRight: 10, fontFamily: MONO, fontSize: fontSize - 1, lineHeight, color: GUTTER_TEXT }}
          >
            {numbers}
          </Text>
        </View>
      </>
    );
  }),
);

/**
 * A code editor made from a plain multiline text field: the text field's children are the coloured pieces of the code, so
 * the colours are drawn by the same text engine that places the caret and nothing can drift out of line. Long lines scroll
 * sideways instead of wrapping, so each line number stays beside its line.
 */
export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor({ value, onChangeText, grammar, fontSize, readOnly, accessibilityLabel = 'Code editor', errorLine }, ref) {
  const input = useRef<TextInput>(null);
  const chrome = useRef<ChromeHandle>(null);
  const selection = useRef({ start: 0, end: 0 });
  const latest = useRef(value);
  latest.current = value;
  const [box, setBox] = useState({ width: 0, height: 0 });

  const lineHeight = Math.round(fontSize * 1.7);
  const lines = lineCount(value);
  const gutter = Math.max(2, String(lines).length) * fontSize * CHAR_WIDTH + 22;
  const tokens = useMemo(() => tokenize(value, grammar), [value, grammar]);
  const textWidth = Math.max(box.width - gutter, (longestLine(value) + 4) * fontSize * CHAR_WIDTH + 24);

  const caretLine = (text: string, at: number) => text.slice(0, at).split('\n').length - 1;

  /** Puts the caret somewhere after the next render has shown the new text. */
  const moveCaret = useCallback((start: number, end = start) => {
    selection.current = { start, end };
    setTimeout(() => {
      input.current?.setSelection(start, end);
    }, 0);
  }, []);

  const change = useCallback(
    (raw: string) => {
      const previous = latest.current;
      const caret = selection.current.start;
      const text = normalizeTyped(raw);
      // Closing brackets and quotes, stepping over a closer, Enter inside {}: the first rule that fits decides.
      const assisted = autoPair(previous, text, grammar, caret) ?? autoUnpair(previous, text, grammar, caret) ?? autoIndent(previous, text, grammar, caret);
      const final = assisted?.text ?? text;
      if (assisted && final === previous) {
        // The typed character was swallowed (typed over a closer). Show it first so the field and the text agree, then take it away.
        latest.current = text;
        onChangeText(text);
        setTimeout(() => {
          latest.current = final;
          onChangeText(final);
          moveCaret(assisted.cursor);
        }, 0);
        return;
      }
      latest.current = final;
      onChangeText(final);
      if (assisted) moveCaret(assisted.cursor);
      else if (text !== raw) moveCaret(Math.min(final.length, caret + (text.length - raw.length) + 1));
    },
    [grammar, moveCaret, onChangeText],
  );

  useImperativeHandle(
    ref,
    () => ({
      insert: (key) => {
        if (readOnly) return;
        const edit = insertAt(latest.current, selection.current, key.insert, key.back ?? 0);
        latest.current = edit.text;
        onChangeText(edit.text);
        moveCaret(edit.cursor);
        input.current?.focus();
      },
      select: (start, end) => {
        moveCaret(start, end);
        input.current?.focus();
        chrome.current?.setCaretLine(caretLine(latest.current, start));
      },
      focus: () => input.current?.focus(),
      blur: () => input.current?.blur(),
    }),
    [moveCaret, onChangeText, readOnly],
  );

  const onSelection = (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
    const { start, end } = e.nativeEvent.selection;
    selection.current = { start, end };
    chrome.current?.setCaretLine(caretLine(latest.current, start));
  };

  const onScroll = (e: NativeSyntheticEvent<TextInputScrollEventData>) => chrome.current?.setScroll(e.nativeEvent.contentOffset.y);

  return (
    <View
      style={{ flex: 1, backgroundColor: EDITOR_BG, flexDirection: 'row', overflow: 'hidden' }}
      onLayout={(e) => setBox({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })}
    >
      <Chrome ref={chrome} lines={lines} lineHeight={lineHeight} fontSize={fontSize} gutter={gutter} errorLine={errorLine} />
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <TextInput
          ref={input}
          multiline
          editable={!readOnly}
          scrollEnabled
          onScroll={onScroll}
          onChangeText={change}
          onSelectionChange={onSelection}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          smartInsertDelete={false}
          keyboardType={Platform.OS === 'ios' ? 'ascii-capable' : 'visible-password'}
          textContentType="none"
          selectionColor="#7b93ff"
          cursorColor="#7b93ff"
          textAlignVertical="top"
          accessibilityLabel={accessibilityLabel}
          style={{
            width: textWidth,
            height: box.height,
            paddingTop: PAD_TOP,
            paddingBottom: PAD_TOP + lineHeight * 2,
            paddingLeft: 4,
            paddingRight: 20,
            fontFamily: MONO,
            fontSize,
            lineHeight,
            color: PLAIN,
            backgroundColor: 'transparent',
          }}
        >
          {tokens.length === 0
            ? ''
            : tokens.map((t, i) => (
                <Text key={i} style={TOKEN_STYLE[t.kind]}>
                  {t.text}
                </Text>
              ))}
        </TextInput>
      </ScrollView>
    </View>
  );
});
