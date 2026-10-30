import type { ToolInfo } from '@/studytools/tools';
import { colors, game } from '@/theme';

/** The soft tint and the strong colour for each tool accent, read while rendering so they follow light and dark. */
export function accentColors(accent: ToolInfo['accent']): { bg: string; fg: string } {
  switch (accent) {
    case 'primary':
      return { bg: colors['primary-fixed'], fg: colors.primary };
    case 'secondary':
      return { bg: colors['secondary-fixed'], fg: colors.secondary };
    case 'tertiary':
      return { bg: colors['tertiary-fixed'], fg: colors.tertiary };
    case 'mint':
      return { bg: 'rgba(34,197,94,0.16)', fg: game['mint-edge'] };
    case 'rose':
      return { bg: 'rgba(255,77,106,0.14)', fg: game['rose-edge'] };
    case 'amber':
      return { bg: 'rgba(255,143,31,0.16)', fg: game['orange-edge'] };
  }
}
