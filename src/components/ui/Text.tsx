import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, FONT_SCALE_CAP, fontFamilyForWeight, typography, type FontWeight, type TypographyVariant } from '@/theme';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  /** Overrides the variant's default weight (maps to a loaded Nunito Sans file). */
  weight?: FontWeight;
  className?: string;
}

/** Static class names so Tailwind's content scan can see them. */
const VARIANT_CLASS: Record<TypographyVariant, string> = {
  'display-hero': 'text-display-hero',
  'headline-lg': 'text-headline-lg',
  'headline-lg-mobile': 'text-headline-lg-mobile',
  'headline-md': 'text-headline-md',
  'headline-sm': 'text-headline-sm',
  'body-lg': 'text-body-lg',
  'body-md': 'text-body-md',
  'body-sm': 'text-body-sm',
  'label-lg': 'text-label-lg',
  'label-md': 'text-label-md',
  'label-sm': 'text-label-sm',
  'stats-counter': 'text-stats-counter',
};

const COLOR_NAMES = Object.keys(colors).join('|');
/** Detects an explicit text colour so the default ink colour does not fight it. */
const HAS_COLOR = new RegExp(
  `(?:^|\\s)(?:[a-z]+:)*text-(?:white|black|transparent|inherit|current|game-[a-z-]+|brand-[A-Za-z0-9]+(?:/\\d+)?|\\[(?:#|rgb)[^\\]]*\\]|(?:${COLOR_NAMES})(?:/\\d+)?|[a-z]+-\\d{2,3}(?:/\\d+)?)(?=\\s|$)`,
);

export function Text({ variant = 'body-md', weight, className = '', style, maxFontSizeMultiplier, ...rest }: TextProps) {
  const resolvedWeight = weight ?? (typography[variant].weight as FontWeight);
  const colorClass = HAS_COLOR.test(className) ? '' : 'text-on-surface';
  return (
    <RNText
      {...rest}
      // The phone's font-size setting still applies, up to a limit per style (see FONT_SCALE_CAP); a screen can pass its own.
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? FONT_SCALE_CAP[variant]}
      className={`${VARIANT_CLASS[variant]} ${colorClass} ${className}`}
      style={[{ fontFamily: fontFamilyForWeight(resolvedWeight) }, style]}
    />
  );
}
