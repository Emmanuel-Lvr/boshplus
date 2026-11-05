import { Text } from '@/components/ui/Text';
import { plainMath } from '@/smartscan/api';
import type { TypographyVariant } from '@/theme';

import { LatexView } from './LatexView';

const SIZE: Partial<Record<TypographyVariant, number>> = { 'body-lg': 17, 'body-md': 15, 'body-sm': 13 };

/**
 * A question's text. Plain text is ordinary app text (fast, selectable, follows the font size setting); text with maths
 * ($...$) is drawn by KaTeX. Screen readers get the maths read out plainly either way.
 */
export function MathText({ text, math, variant = 'body-lg', color, className = '' }: { text: string; math: boolean; variant?: TypographyVariant; color: string; className?: string }) {
  if (!math || !text.includes('$')) {
    return (
      <Text variant={variant} className={className} style={{ color }} selectable>
        {text}
      </Text>
    );
  }
  return <LatexView text={text} color={color} size={SIZE[variant] ?? 16} label={plainMath(text)} />;
}
