import type { StyleProp, TextStyle } from 'react-native';
import { Platform, StyleSheet, Text } from 'react-native';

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
 * iOS draws a one-line Text with lineHeight = size by keeping the font's descent at the bottom and cutting the top, and the
 * font's line is 1.2 em tall (ascent 1056 + descent 96 per 960). Glyphs that reach above 0.9 em (lock 920, the round ones
 * 880) lost their top edge. So on iOS the box gets the full 1.2 em, grown upwards only (negative top margin): every glyph
 * stays exactly where it was and the layout keeps its size, but nothing is cut.
 */
const LINE = 1.2;
const IOS_HEADROOM = Platform.OS === 'ios';

/** The taller iOS box, its extra height taken off a top margin the caller set (so a nudge like `marginTop: 2` still applies). */
function headroom(size: number, style: StyleProp<TextStyle>): TextStyle {
  const own = StyleSheet.flatten(style) ?? {};
  const top = [own.marginTop, own.marginVertical, own.margin].find((m) => typeof m === 'number') as number | undefined;
  return { lineHeight: size * LINE, height: size * LINE, marginTop: (top ?? 0) - size * (LINE - 1) };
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
        IOS_HEADROOM && headroom(size, style),
      ]}
    >
      {String.fromCodePoint(codepoint)}
    </Text>
  );
}
