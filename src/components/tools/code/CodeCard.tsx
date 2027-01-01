import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { ScrollView, Text as RNText, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { EDITOR_BG, GUTTER_TEXT, MONO, PLAIN, TOKEN_STYLE } from '@/components/code/CodeEditor';
import { LanguageLogo } from '@/components/code/parts';
import { T } from '@/components/kit';
import { tokenize, type Token } from '@/studytools/code/highlight';
import type { Grammar, LanguageId } from '@/studytools/code/languages';
import { isDark } from '@/theme';

/** The coloured pieces of some code, one list for each line. */
export function codeRows(code: string, grammar: Grammar): Token[][] {
  const rows: Token[][] = [[]];
  for (const token of tokenize(code, grammar)) {
    token.text.split('\n').forEach((text, i) => {
      if (i > 0) rows.push([]);
      if (text !== '') rows[rows.length - 1].push({ kind: token.kind, text });
    });
  }
  return rows;
}

/** One line of code. It never wraps: what does not fit is cut, or scrolls with its card. */
export function CodeLine({ row, size = 15, height = 31, fit }: { row: Token[]; size?: number; height?: number; /** Shrink a long line instead of cutting it. */ fit?: boolean }) {
  return (
    <RNText numberOfLines={1} adjustsFontSizeToFit={fit} minimumFontScale={0.6} maxFontSizeMultiplier={1.15} style={{ height, lineHeight: height, fontFamily: MONO, fontSize: size, color: PLAIN }}>
      {row.length === 0 ? ' ' : null}
      {row.map((token, i) => (
        <RNText key={i} style={TOKEN_STYLE[token.kind]}>
          {token.text}
        </RNText>
      ))}
    </RNText>
  );
}

const lip = () => (isDark() ? '#0b0b15' : '#c9bdf5');

/** The dark window code lives in: a bar with the language's logo and the file's name, then whatever goes under it. */
export function CodeFrame({ language, name, right, children, height, style }: { language: LanguageId; name: string; right?: ReactNode; children: ReactNode; /** Of everything under the bar. */ height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: 20, marginBottom: 4, backgroundColor: EDITOR_BG, boxShadow: `0 4px 0 0 ${lip()}` }, style]}>
      <View style={{ height: 46, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#20203e' }}>
        <View style={{ width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }}>
          <LanguageLogo language={language} size={21} />
        </View>
        <T size={15} lh={20} w="800" color="#e8e6ff" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flex: 1 }}>
          {name}
        </T>
        {right}
      </View>
      <View style={{ height, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/** The gold band on the line that is running. It slides from line to line. */
function RunningLine({ line, height }: { line: number; height: number }) {
  const calm = useReducedMotion();
  const y = useSharedValue((line - 1) * height);
  useEffect(() => {
    const to = (line - 1) * height;
    y.value = calm ? to : withTiming(to, { duration: 300, easing: Easing.bezier(0.4, 0, 0.2, 1) });
  }, [calm, height, line, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 9, height, borderLeftWidth: 6, borderLeftColor: '#FFC93C', backgroundColor: 'rgba(255,201,60,.24)' }, anim]} />;
}

/** Code to read: numbered lines that slide sideways together when they are long. */
export function CodeCard({ code, grammar, language, name, size = 15, rowHeight = 31, running, maxRows, children }: { code: string; grammar: Grammar; language: LanguageId; name: string; size?: number; rowHeight?: number; /** The line to light up (1-based). */ running?: number; /** Longer code scrolls inside its card, keeping the lit line in view. */ maxRows?: number; children?: ReactNode }) {
  const rows = useMemo(() => codeRows(code.replace(/\s+$/, ''), grammar), [code, grammar]);
  const gutter = String(rows.length).length * 9 + 24;
  const scroller = useRef<ScrollViewInstance>(null);
  const long = maxRows !== undefined && rows.length > maxRows;
  useEffect(() => {
    if (long && running) scroller.current?.scrollTo({ y: Math.max(0, (running - Math.ceil(maxRows / 2)) * rowHeight), animated: true });
  }, [long, maxRows, rowHeight, running]);
  const body = (
      <View accessible accessibilityLabel={code} style={{ paddingVertical: 9, flexDirection: 'row' }}>
        {running ? <RunningLine line={running} height={rowHeight} /> : null}
        <View style={{ width: gutter }}>
          {rows.map((_, i) => (
            <RNText key={i} maxFontSizeMultiplier={1.1} style={{ height: rowHeight, lineHeight: rowHeight, textAlign: 'right', paddingRight: 12, fontFamily: MONO, fontSize: 14, color: GUTTER_TEXT }}>
              {i + 1}
            </RNText>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingRight: 16 }}>
          <View>
            {rows.map((row, i) => (
              <CodeLine key={i} row={row} size={size} height={rowHeight} />
            ))}
          </View>
        </ScrollView>
        {children}
      </View>
  );
  return (
    <CodeFrame language={language} name={name} height={long ? maxRows * rowHeight + 9 : undefined}>
      {long ? (
        <ScrollView ref={scroller} nestedScrollEnabled showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </CodeFrame>
  );
}
