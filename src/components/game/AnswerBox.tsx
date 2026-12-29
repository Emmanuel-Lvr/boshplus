import { View } from 'react-native';

import { Row, T, kp } from '@/components/kit';
import { Rich } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { isDark } from '@/theme';

import { answerInk } from './AnswerSheet';

/** Answers up to this long stand side by side; longer ones go one under the other. */
const SHORT = 14;
export const answersWide = (...texts: string[]) => texts.some((x) => x.length > SHORT);

/** What the student said, or the right answer, in its own colour. A question left empty has no `text`: the label says it. */
export function AnswerBox({ kind, label, text, wide }: { kind: 'right' | 'wrong' | 'empty'; label: string; text: string | null; wide: boolean }) {
  const p = kp();
  const { ink, bg } = kind === 'empty' ? { ink: p.sub, bg: isDark() ? p.track : '#eeecf8' } : answerInk(kind === 'right');
  return (
    <View style={{ flex: wide ? undefined : 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: bg, gap: 2 }}>
      <Row gap={5}>
        <ArtIcon name={kind === 'right' ? 'ui-done' : kind === 'empty' ? 'ui-blank' : 'ui-wrong'} size={18} />
        <T k="lbl" size={13} lh={18} w="800" color={ink} style={{ flex: 1 }}>
          {label}
        </T>
      </Row>
      {text === null ? null : <Rich text={text} w="800" size={wide ? 16 : 20} lh={wide ? 22 : 27} color={ink} />}
    </View>
  );
}
