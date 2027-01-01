import { Text } from '@/components/ui/Text';
import { plainMaths } from '@/lib/maths-text';
import { plainMath } from '@/smartscan/api';
import type { TypographyVariant } from '@/theme';

import { LatexView } from './LatexView';

const SIZE: Partial<Record<TypographyVariant, number>> = { 'body-lg': 17, 'body-md': 15, 'body-sm': 13 };

/**
 * A question's text. Plain text is ordinary app text (fast, selectable, follows the font size setting); text with maths
 * ($...$) is drawn by KaTeX. Screen readers get the maths read out plainly either way.
 */
export function MathText({ text, math, variant = 'body-lg', color, className = '', plainFirst }: { text: string; math: boolean; variant?: TypographyVariant; color: string; className?: string; /** Shows the words plainly until the maths has been drawn. */ plainFirst?: boolean }) {
  const plain = (words: string) => (
    <Text variant={variant} className={className} style={{ color }} selectable>
      {words}
    </Text>
  );
  if (!math || !text.includes('$')) {
    return plain(text);
  }
  return <LatexView text={text} color={color} size={SIZE[variant] ?? 16} label={plainMath(text)} waiting={plainFirst ? plain(plainMaths(text)) : undefined} />;
}
