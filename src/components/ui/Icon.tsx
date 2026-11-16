import type { StyleProp, TextStyle } from 'react-native';
import { Text } from 'react-native';

import codepoints from './material-symbols.json';

/** Legacy Material Icons names that Stitch still emits, mapped to their Material Symbols equivalents. */
const ALIASES: Record<string, string> = {
  bookmark_border: 'bookmark',
  chat_bubble_outline: 'chat_bubble',
  help_outline: 'help',
};

const CODEPOINTS = codepoints as Record<string, number>;

export interface IconProps {
  /** A Material Symbols name exactly as written in the Stitch HTML, e.g. `local_fire_department`. */
  name: string;
  size?: number;
  color?: string;
  /** Draws the filled form of the icon (Material Symbols FILL 1). */
  fill?: boolean;
  style?: StyleProp<TextStyle>;
}

/**
 * Stitch draws every icon with Google's Material Symbols Outlined font. We load the same
 * font and render each glyph by codepoint (ligature substitution is unreliable in React
 * Native text), so icons match the design exactly and every Stitch icon name works as-is.
 * `material-symbols.json` is generated from the font's own character map.
 */
export function Icon({ name, size = 24, color, fill, style }: IconProps) {
  const codepoint = CODEPOINTS[ALIASES[name] ?? name];
  if (codepoint === undefined) {
    if (__DEV__) console.warn(`[Icon] Unknown Material Symbols name: "${name}"`);
    return <Text style={{ width: size, height: size }} accessible={false} />;
  }
  return (
    <Text
      accessible={false}
      allowFontScaling={false}
      style={[
        {
          fontFamily: fill ? 'MaterialSymbolsOutlined_400Regular_Filled' : 'MaterialSymbolsOutlined_400Regular',
          fontSize: size,
          lineHeight: size,
          width: size,
          height: size,
          textAlign: 'center',
          color,
          fontWeight: 'normal',
        },
        style,
      ]}
    >
      {String.fromCodePoint(codepoint)}
    </Text>
  );
}
