import { View } from 'react-native';

import { LatexView } from '@/components/smartscan/LatexView';
import { plainMaths } from '@/lib/maths-text';
import { plainForSpeech } from '@/lib/speech-text';
import { colors } from '@/theme';

import { RichText } from './RichText';

/** Maths between dollar signs ($x^2$, $$...$$) — a lone price ("$5") does not count. */
const HAS_MATH = /\$\$[^$]+\$\$|\$[^$\n]*[\\^_{}=][^$\n]*\$/;
/** A Markdown table: a row of cells over a ---|--- rule. */
const HAS_TABLE = /^\s*\|.*\|\s*\n\s*\|?\s*:?-{3,}/m;

/**
 * One of Ollie's answers. A finished answer with maths or a table is drawn by KaTeX in one web view (headings, steps,
 * bold, code and tables included). Everything else, and any answer still arriving, is ordinary app text with the maths
 * written readably (x², √x), so streaming stays fast and nothing shows raw LaTeX.
 */
export function AnswerView({ text, final }: { text: string; final: boolean }) {
  if (final && (HAS_MATH.test(text) || HAS_TABLE.test(text))) {
    return (
      <View style={{ minHeight: 24 }}>
        <LatexView text={text} markdown color={colors['on-surface']} accent={colors.primary} soft={colors['surface-container']} size={15} label={plainForSpeech(text)} />
      </View>
    );
  }
  return <RichText text={plainMaths(text)} />;
}
