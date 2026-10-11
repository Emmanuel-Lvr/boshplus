import { useMemo } from 'react';
import { Text as RNText, type TextStyle } from 'react-native';

import { tokenize } from '@/studytools/code/highlight';
import type { Grammar, LanguageId } from '@/studytools/code/languages';

import { MONO, PLAIN, TOKEN_STYLE } from './CodeEditor';

/** The grammar that colours each kind of code on the reading screens. */
export const grammarOf = (language: LanguageId | 'cpp' | 'sql' | 'python' | 'javascript'): Grammar =>
  language === 'python' ? 'python' : language === 'javascript' || language === 'web' ? 'js' : language === 'sql' ? 'sql' : 'clike';

/**
 * Some code, coloured as the editor colours it. Read-only: for puzzles, questions and answers. The pieces join back into
 * exactly the text, so nothing is lost or reflowed.
 */
export function CodeText({ code, grammar, size = 13, lineHeight, selectable = false, style }: { code: string; grammar: Grammar; size?: number; lineHeight?: number; selectable?: boolean; style?: TextStyle }) {
  const tokens = useMemo(() => tokenize(code, grammar), [code, grammar]);
  return (
    <RNText selectable={selectable} style={[{ fontFamily: MONO, fontSize: size, lineHeight: lineHeight ?? Math.round(size * 1.55), color: PLAIN }, style]}>
      {tokens.map((t, i) => (
        <RNText key={i} style={TOKEN_STYLE[t.kind]}>
          {t.text}
        </RNText>
      ))}
    </RNText>
  );
}
