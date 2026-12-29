import { Image, type ImageSource } from 'expo-image';
import { Children, type ReactNode, useState } from 'react';
import { Pressable, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type TextProps as RNTextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/ui/Icon';
import { GameIcon, gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { fontFamilyForWeight, isDark, type FontWeight } from '@/theme';

import { fill as fillOf, K, kp, tint as tintOf, type Fill, type Tone } from './palette';

export { Bob, Confetti, Pop, Shine } from '@/components/home/HomeFx';
export { Pulse } from './motion';
export { Rise } from '@/components/ui/motion';
export { fill, K, kp, tint, type Fill, type Tone } from './palette';

/**
 * The parts every redesigned screen is built from: one React Native part per class of the design's stylesheet (`app.css` of
 * the canvas "BoshPlus app redesign"), with the same sizes, radii, borders and lips. Colours are read while rendering.
 */

/* ---------- type ---------- */

export type TextKind = 'hero' | 'big' | 'h1' | 'h2' | 'h3' | 'blg' | 'b' | 'sm' | 'lbl' | 'tag' | 'num';
/** size, line height, weight, and how far the phone's font-size setting may enlarge it. */
const TYPE: Record<TextKind, [number, number, FontWeight, number]> = {
  hero: [40, 48, '900', 1.1],
  big: [32, 38, '900', 1.15],
  h1: [26, 34, '900', 1.15],
  h2: [22, 28, '900', 1.2],
  h3: [18, 24, '900', 1.25],
  blg: [17, 26, '400', 1.4],
  b: [15, 22, '400', 1.4],
  sm: [13, 18, '400', 1.4],
  lbl: [13, 16, '800', 1.3],
  tag: [11, 14, '800', 1.3],
  num: [20, 24, '900', 1.15],
};

export interface TProps extends RNTextProps {
  /** The design's type class (`h1`, `b`, `tag`…). Body (`b`) when left out. */
  k?: TextKind;
  /** Weight override (the design's `w6`…`w9`). */
  w?: FontWeight;
  color?: string;
  center?: boolean;
  size?: number;
  lh?: number;
}

/** Text in one of the design's type styles. */
export function T({ k = 'b', w, color, center, size, lh, style, maxFontSizeMultiplier, ...rest }: TProps) {
  const [fs, line, weight, cap] = TYPE[k];
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? cap}
      style={[
        { fontFamily: fontFamilyForWeight(w ?? weight), fontSize: size ?? fs, lineHeight: lh ?? (size ? Math.round(size * 1.3) : line), color: color ?? kp().text },
        k === 'tag' ? { textTransform: 'uppercase', letterSpacing: 0.66 } : null,
        k === 'hero' ? { letterSpacing: -0.4 } : null,
        center ? { textAlign: 'center' } : null,
        style,
      ]}
    />
  );
}

/* ---------- layout helpers ---------- */

export function Row({ gap = 0, top, between, center, wrap, f1, style, children, ...rest }: { gap?: number; top?: boolean; between?: boolean; center?: boolean; wrap?: boolean; f1?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode } & Omit<React.ComponentProps<typeof View>, 'style'>) {
  return (
    <View
      {...rest}
      style={[{ flexDirection: 'row', alignItems: top ? 'flex-start' : 'center', gap }, between ? { justifyContent: 'space-between' } : null, center ? { justifyContent: 'center' } : null, wrap ? { flexWrap: 'wrap' } : null, f1 ? { flex: 1, minWidth: 0 } : null, style]}
    >
      {children}
    </View>
  );
}

export function Col({ gap = 0, f1, center, style, children, ...rest }: { gap?: number; f1?: boolean; center?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode } & Omit<React.ComponentProps<typeof View>, 'style'>) {
  return (
    <View {...rest} style={[{ gap }, f1 ? { flex: 1, minWidth: 0 } : null, center ? { alignItems: 'center' } : null, style]}>
      {children}
    </View>
  );
}

/** A grid of equal columns (the design's `grid2` / `grid3` / `grid4`). Children are laid out in rows of `cols`. */
export function Grid({ cols, gap, children, style }: { cols: 2 | 3 | 4; gap?: number; children: ReactNode[]; style?: StyleProp<ViewStyle> }) {
  const g = gap ?? (cols === 2 ? 12 : cols === 3 ? 10 : 8);
  const rows: ReactNode[][] = [];
  const items = children.filter((c) => c !== null && c !== undefined && c !== false);
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={[{ gap: g }, style]}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: g }}>
          {row.map((cell, c) => (
            <View key={c} style={{ flex: 1, minWidth: 0 }}>
              {cell}
            </View>
          ))}
          {/* An incomplete last row keeps its cells the same width as the rows above. */}
          {Array.from({ length: cols - row.length }).map((_, c) => (
            <View key={`e${c}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/* ---------- surfaces ---------- */

export interface KCardProps {
  children?: ReactNode;
  /** A long press (a menu of what else can be done with it). */
  onLongPress?: () => void;
  /** 12 px padding and an 18 px radius (the design's `tight`). */
  tight?: boolean;
  /** Selected: tinted, with a blue border and lip. */
  sel?: boolean;
  /** Locked: dashed outline, no fill, no lip. */
  lock?: boolean;
  /** No lip under the card. */
  flat?: boolean;
  /** No padding; content is clipped to the card's corners. */
  p0?: boolean;
  bg?: string;
  borderColor?: string;
  lipColor?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'radio' | 'checkbox' | 'link';
  accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean; expanded?: boolean };
  disabled?: boolean;
}

/** Pressed state for a Pressable. A style function on Pressable drops its static styles under NativeWind, so styles are computed from this instead. */
export function usePressed() {
  const [pressed, set] = useState(false);
  return { pressed, onPressIn: () => set(true), onPressOut: () => set(false) };
}

/** The design's card: white, a 1.5 px line, 22 px corners and a 4 px lip. Sinks onto its lip while pressed. */
export function KCard({ children, tight, sel, lock, flat, p0, bg, borderColor, lipColor, style, onPress, onLongPress, disabled, ...a11y }: KCardProps) {
  const p = kp();
  const { pressed, ...press } = usePressed();
  const lip = lock || flat ? null : (lipColor ?? (sel ? K.blue : p.line));
  const base: ViewStyle = {
    backgroundColor: bg ?? (lock ? 'transparent' : sel ? p.tint : p.card),
    borderWidth: sel ? 2 : 1.5,
    borderColor: borderColor ?? (sel ? K.blue : p.line),
    borderStyle: lock ? 'dashed' : 'solid',
    borderRadius: tight ? 18 : 22,
    padding: p0 ? 0 : tight ? 12 : 16,
    overflow: p0 ? 'hidden' : undefined,
    marginBottom: lip ? 4 : 0,
  };
  if (!onPress) return <View style={[base, lip ? { boxShadow: `0 4px 0 0 ${lip}` } : null, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole={a11y.accessibilityRole ?? 'button'}
      accessibilityLabel={a11y.accessibilityLabel}
      accessibilityState={a11y.accessibilityState}
      disabled={disabled}
      {...press}
      onLongPress={onLongPress}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[base, lip ? (pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${lip}` }) : pressed ? { opacity: 0.85 } : null, style]}
    >
      {children}
    </Pressable>
  );
}

/** The navy hero block. */
export function Hero({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return <View style={[{ backgroundColor: p.hero, borderRadius: 22, padding: 18, marginBottom: 5, boxShadow: `0 5px 0 0 ${p.heroEdge}` }, style]}>{children}</View>;
}

/** A quiet note: an icon and a line or two on the halo colour. */
export function Note({ icon, iconColor, picture, children, style }: { icon?: string; iconColor?: string; /** Draw the icon as the app's own picture when it has one (`gamePicture`). */ picture?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <View style={[{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.halo }, style]}>
      {icon ? picture && gamePicture(icon) ? <GameIcon name={icon} size={18} /> : <Icon name={icon} size={18} color={iconColor ?? p.mute} /> : null}
      {isPlainText(children) ? (
        <T k="sm" color={p.sub} style={{ flex: 1 }}>
          {children}
        </T>
      ) : (
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      )}
    </View>
  );
}

/** Text only: a string or number, or several (as `{a} more words {b}` gives), which must sit inside one Text, never a View. */
function isPlainText(children: ReactNode): boolean {
  const parts = Children.toArray(children);
  return parts.length > 0 && parts.every((c) => typeof c === 'string' || typeof c === 'number');
}

export const Divider = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[{ height: 1.5, backgroundColor: kp().line }, style]} />;

/* ---------- buttons ---------- */

export type BtnTone = 'primary' | 'gold' | 'mint' | 'violet' | 'soft' | 'lilac' | 'ghost' | 'danger' | 'off' | 'right' | 'wrong' | 'white';

function btnColours(tone: BtnTone): { bg: string; fg: string; edge: string | null; border?: string } {
  const p = kp();
  switch (tone) {
    case 'primary':
      return { bg: K.blue, fg: '#ffffff', edge: K.blueEdge };
    case 'gold':
      return { bg: K.gold, fg: K.ink, edge: K.goldEdge };
    case 'mint':
      return { bg: K.mint, fg: '#052e16', edge: K.mintEdge };
    case 'violet':
      return { bg: K.violet, fg: '#ffffff', edge: K.violetEdge };
    case 'soft':
      return { bg: p.tint, fg: p.onTint, edge: p.tintEdge };
    // The second button on the lilac pages (canvas "BoshPlus Mistakes + Revision redesign").
    case 'lilac':
      return { bg: isDark() ? p.violetBg : '#e6deff', fg: isDark() ? p.violetInk : '#4a2bd1', edge: null };
    case 'ghost':
      return { bg: p.card, fg: p.text, edge: p.line, border: p.line };
    case 'danger':
      return { bg: p.roseBg, fg: p.roseInk, edge: null };
    // The answer sheet's Continue: deep enough for white text to read easily.
    case 'right':
      return { bg: '#11803c', fg: '#ffffff', edge: '#0a5c2a' };
    case 'wrong':
      return { bg: '#c2183f', fg: '#ffffff', edge: '#8f0f2d' };
    // On a violet card, so the same in both themes.
    case 'white':
      return { bg: '#ffffff', fg: '#4a2bd1', edge: '#d9ceff' };
    case 'off':
      return { bg: p.track, fg: p.mute, edge: null };
  }
}

export interface BtnProps {
  label: string;
  tone?: BtnTone;
  /** The 44 px size. */
  sm?: boolean;
  icon?: string;
  trailingIcon?: string;
  /** Draw the icons filled. */
  iconFill?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Stretch to share a row equally with its neighbours. */
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  /** Anything drawn behind the label (a shine). */
  under?: ReactNode;
}

/** The design's button: 56 px (44 small), 16 px corners, a 5 px lip (4 on soft and ghost, 3 on small) it sinks onto when pressed. */
export function Btn({ label, tone = 'primary', sm, icon, trailingIcon, iconFill, onPress, disabled, flex, style, accessibilityLabel, accessibilityHint, testID, under }: BtnProps) {
  const c = btnColours(disabled && tone !== 'off' ? 'off' : tone);
  const lip = c.edge ? (sm ? 3 : tone === 'soft' || tone === 'ghost' ? 4 : 5) : 0;
  const reserve = sm ? 3 : 5;
  const iconSize = sm ? 20 : 24;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || tone === 'off' }}
      disabled={disabled || !onPress}
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      style={[{ marginBottom: reserve }, flex ? { flex: 1, minWidth: 0 } : null, style]}
    >
      {({ pressed }) => (
        <View
          style={[
            { height: sm ? 44 : 56, paddingHorizontal: sm ? 16 : 20, borderRadius: sm ? 14 : 16, backgroundColor: c.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
            c.border ? { borderWidth: 1.5, borderColor: c.border } : null,
            lip ? (pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 ${lip}px 0 0 ${c.edge}` }) : pressed ? { opacity: 0.85 } : null,
          ]}
        >
          {under}
          {icon ? <Icon name={icon} size={iconSize} color={c.fg} fill={iconFill} /> : null}
          <T k="b" w="900" size={sm ? 15 : 17} lh={20} color={c.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
            {label}
          </T>
          {trailingIcon ? <Icon name={trailingIcon} size={iconSize} color={c.fg} fill={iconFill} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** A text link: 44 px tall, 15/800 in the primary colour. */
export function LinkBtn({ label, icon, trailingIcon, onPress, color, center, style, accessibilityLabel }: { label: string; icon?: string; trailingIcon?: string; onPress?: () => void; color?: string; center?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const c = color ?? kp().primary;
  const { pressed, ...press } = usePressed();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} hitSlop={4} {...press} style={[{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 }, center ? { justifyContent: 'center', alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style]}>
      {icon ? <Icon name={icon} size={20} color={c} /> : null}
      <T k="b" w="800" color={c} numberOfLines={1}>
        {label}
      </T>
      {trailingIcon ? <Icon name={trailingIcon} size={20} color={c} /> : null}
    </Pressable>
  );
}

/** A round 44 px icon button; `solid` gives it the card look with a lip. `badge` puts a red count on its corner. */
export function IconBtn({ icon, label, onPress, solid, color, fill, badge, size = 24, disabled, style }: { icon: string; label: string; onPress?: () => void; solid?: boolean; color?: string; fill?: boolean; badge?: number | string; size?: number; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={disabled ? { disabled: true } : undefined} disabled={disabled} onPress={onPress} hitSlop={2} style={[solid ? { marginBottom: 3 } : null, disabled ? { opacity: 0.35 } : null, style]}>
      {({ pressed }) => (
        <View
          style={[
            { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
            solid ? { backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line } : null,
            solid ? (pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${p.line}` }) : pressed ? { opacity: 0.6 } : null,
          ]}
        >
          <Icon name={icon} size={size} color={color ?? p.text} fill={fill} />
          {badge !== undefined && badge !== 0 ? <Badge value={badge} /> : null}
        </View>
      )}
    </Pressable>
  );
}

export function Badge({ value, style }: { value: number | string; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 999, backgroundColor: K.badge, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T k="tag" w="900" color="#ffffff" size={11} lh={14} maxFontSizeMultiplier={1} style={{ letterSpacing: 0 }}>
        {value}
      </T>
    </View>
  );
}

/** The floating pill button above the tab bar. */
export function Fab({ label, icon, iconSize = 22, onPress, style, accessibilityLabel }: { label: string; icon?: string; iconSize?: number; onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} style={[{ marginBottom: 5 }, style]}>
      {({ pressed }) => (
        <View style={[{ height: 56, paddingLeft: 16, paddingRight: 20, borderRadius: 999, backgroundColor: K.blue, flexDirection: 'row', alignItems: 'center', gap: 8 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 5px 0 0 ${K.blueEdge}` }]}>
          {icon ? <Icon name={icon} size={iconSize} color="#ffffff" /> : null}
          <T k="b" w="900" size={16} lh={20} color="#ffffff" numberOfLines={1}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/* ---------- chips, pills, tiles ---------- */

/** A 44 px filter chip. `on` tints it and gives it a blue border and lip. */
export function Chip({ label, on, icon, art, iconFill, onPress, style, accessibilityLabel }: { label: string; on?: boolean; icon?: string; /** A picture (a subject's, say), shown instead of the icon. */ art?: ImageSource | number; iconFill?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  const edge = on ? K.blue : p.line;
  const fg = on ? p.onTint : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!on }}
      onPress={() => {
        haptic.select();
        playEvent(on ? 'chip.off' : 'chip.on');
        onPress?.();
      }}
      style={[{ marginBottom: 3 }, style]}
    >
      {({ pressed }) => (
        <View style={[{ height: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: edge, backgroundColor: on ? p.tint : p.card, flexDirection: 'row', alignItems: 'center', gap: 6 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${edge}` }]}>
          {art ? <Image source={art} contentFit="contain" style={{ width: 26, height: 26, marginVertical: -4 }} accessible={false} /> : icon ? gamePicture(icon) ? <GameIcon name={icon} size={20} /> : <Icon name={icon} size={18} color={fg} fill={iconFill} /> : null}
          <T k="b" w="800" size={14} lh={18} color={fg} numberOfLines={1}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

export interface KPillProps {
  label?: string;
  /** A picture (a subject's, say), shown instead of the icon. */
  art?: ImageSource | number;
  tone?: Tone;
  fill?: Fill;
  /** The gold XP pill. */
  xp?: boolean;
  /** 36 px tall with 14 px text. */
  lg?: boolean;
  icon?: string;
  /** Icons in pills are filled unless told otherwise. */
  iconFill?: boolean;
  bg?: string;
  fg?: string;
  /** Show the label in capitals without changing its text. */
  upper?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: ReactNode;
}

/** A small status pill: 28 px tall, 12/800. */
export function KPill({ label, tone, fill, xp, lg, upper, icon, art, iconFill = true, bg, fg, style, accessibilityLabel, children }: KPillProps) {
  const c = xp ? { bg: K.xp, fg: K.onXp } : fill ? fillOf(fill) : tone ? tintOf(tone) : { bg: bg ?? kp().track, fg: fg ?? kp().sub };
  const ink = fg ?? c.fg;
  return (
    <View accessible={!!accessibilityLabel || undefined} accessibilityLabel={accessibilityLabel} style={[{ height: lg ? 36 : 28, paddingHorizontal: lg ? 12 : 10, borderRadius: 999, backgroundColor: bg ?? c.bg, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', flexShrink: 0 }, style]}>
      {art ? <Image source={art} contentFit="contain" style={{ width: lg ? 22 : 18, height: lg ? 22 : 18 }} accessible={false} /> : icon ? gamePicture(icon) ? <GameIcon name={icon} size={lg ? 20 : 16} /> : <Icon name={icon} size={lg ? 18 : 14} color={ink} fill={iconFill} /> : null}
      {label !== undefined ? (
        <T k="lbl" size={lg ? 14 : 12} lh={lg ? 18 : 16} color={ink} numberOfLines={1} style={upper ? { textTransform: 'uppercase' } : undefined}>
          {label}
        </T>
      ) : null}
      {children}
    </View>
  );
}

/** A square icon tile: 44 px (36 small, 56 large, 72 extra large), tinted or filled. */
export function Ico({ icon, tone, fill, size = 'md', round, iconSize, iconFill = true, bg, fg, style, children }: { icon?: string; tone?: Tone; fill?: Fill; size?: 'sm' | 'md' | 'lg' | 'xl'; round?: boolean; iconSize?: number; iconFill?: boolean; bg?: string; fg?: string; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const c = fill ? fillOf(fill) : tintOf(tone ?? 'blue');
  const [box, r, glyph] = size === 'sm' ? [36, 12, 20] : size === 'lg' ? [56, 18, 28] : size === 'xl' ? [72, 22, 40] : [44, 14, 24];
  return (
    <View style={[{ width: box, height: box, borderRadius: round ? 999 : r, backgroundColor: bg ?? c.bg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, style]}>
      {icon ? <Icon name={icon} size={iconSize ?? glyph} color={fg ?? c.fg} fill={iconFill} /> : null}
      {children}
    </View>
  );
}

/** A round picture: 44 px (32 small, 64 large, 96 extra large); `ring` draws the blue selection ring. */
export function Av({ source, size = 'md', px, ring, style, accessibilityLabel }: { source: ImageSource | number | string | null | undefined; size?: 'sm' | 'md' | 'lg' | 'xl'; px?: number; ring?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const d = px ?? (size === 'sm' ? 32 : size === 'lg' ? 64 : size === 'xl' ? 96 : 44);
  const img = <Image source={source as ImageSource} contentFit="cover" accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={{ width: d, height: d, borderRadius: 999 }} />;
  if (!ring) return <View style={[{ width: d, height: d, borderRadius: 999, overflow: 'hidden', flexShrink: 0, backgroundColor: kp().track }, style]}>{img}</View>;
  return <View style={[{ padding: 2, borderWidth: 3, borderColor: K.blue, borderRadius: 999, flexShrink: 0 }, style]}>{img}</View>;
}

/* ---------- progress ---------- */

const BAR_COLOUR = { blue: K.blue, gold: K.gold, mint: K.mint, violet: K.violet, orange: K.orange, rose: K.rose } as const;

/** A progress bar: 10 px (14 thick, 6 thin). `value` is 0 to 100. */
export function Bar({ value, tone = 'blue', thick, thin, track, color, style, accessibilityLabel }: { value: number; tone?: keyof typeof BAR_COLOUR; thick?: boolean; thin?: boolean; track?: string; color?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessible={!!accessibilityLabel} accessibilityRole={accessibilityLabel ? 'progressbar' : undefined} accessibilityLabel={accessibilityLabel} style={[{ height: thick ? 14 : thin ? 6 : 10, borderRadius: 999, backgroundColor: track ?? kp().track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: 999, backgroundColor: color ?? BAR_COLOUR[tone] }} />
    </View>
  );
}

export type SegState = 'off' | 'on' | 'ok' | 'no' | 'now';
/** One short segment per step (a quiz's questions). */
export function Segs({ items, style, accessibilityLabel }: { items: SegState[]; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  const colour = { off: p.track, on: K.blue, ok: K.mint, no: K.rose, now: K.gold };
  return (
    <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={[{ flexDirection: 'row', gap: 4 }, style]}>
      {items.map((s, i) => (
        <View key={i} style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: colour[s] }} />
      ))}
    </View>
  );
}

/** A progress ring: 132 px (88 medium, 56 small) with a 13 px band (10 and 7). `value` is 0 to 100; children sit in the middle. */
export function Ring({ value, color = K.blue, size = 'lg', track, hole, children, style, accessibilityLabel }: { value: number; color?: string; size?: 'lg' | 'md' | 'sm'; track?: string; /** The colour inside the ring (the card colour when left out). */ hole?: string; children?: ReactNode; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  const [d, band] = size === 'lg' ? [132, 13] : size === 'md' ? [88, 10] : [56, 7];
  const r = (d - band) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessible={!!accessibilityLabel} accessibilityRole={accessibilityLabel ? 'image' : undefined} accessibilityLabel={accessibilityLabel} style={[{ width: d, height: d, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, style]}>
      <Svg width={d} height={d} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={d / 2} cy={d / 2} r={r} stroke={track ?? p.track} strokeWidth={band} fill={hole ?? p.card} />
        {pct > 0 ? <Circle cx={d / 2} cy={d / 2} r={r} stroke={color} strokeWidth={band} fill="none" strokeDasharray={`${(c * pct) / 100} ${c}`} /> : null}
      </Svg>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

/* ---------- navigation ---------- */

/** A 56 px header row: a back button, a title, and whatever goes on the right. Pads itself below the status bar. */
export function Hdr({ title, onBack, backIcon = 'arrow_back', backLabel = 'Back', right, children, inset = true, style }: { title?: string; onBack?: () => void; backIcon?: string; backLabel?: string; right?: ReactNode; children?: ReactNode; inset?: boolean; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ paddingTop: inset ? insets.top : 0 }, style]}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 }}>
        {onBack ? (
          <IconBtn
            icon={backIcon}
            label={backLabel}
            onPress={() => {
              playEvent(backIcon === 'close' ? 'sheet.close' : 'nav.back');
              onBack();
            }}
          />
        ) : null}
        {title !== undefined ? (
          <T k="h3" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {title}
          </T>
        ) : null}
        {children}
        {right}
      </View>
    </View>
  );
}

export interface SegItem<K extends string> {
  key: K;
  label: string;
  icon?: string;
}
/** A segmented switch: a track with one raised item. */
export function Seg<K extends string>({ items, value, onChange, height = 40, fontSize = 14, style, accessibilityLabel }: { items: SegItem<K>[]; value: K; onChange: (key: K) => void; height?: number; fontSize?: number; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: p.track }, style]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={it.label}
            onPress={() => {
              if (on) return;
              haptic.select();
              playEvent('segment.change');
              onChange(it.key);
            }}
            style={[{ flex: 1, height, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, on ? { backgroundColor: p.card, boxShadow: `0 2px 0 0 ${p.line}` } : null]}
          >
            {it.icon ? <Icon name={it.icon} size={18} color={on ? p.text : p.sub} /> : null}
            <T k="b" w="800" size={fontSize} lh={18} color={on ? p.text : p.sub} numberOfLines={1}>
              {it.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- lists ---------- */

/** A card that holds rows separated by lines. */
export function List({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return <View style={[{ backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, borderRadius: 22, overflow: 'hidden', marginBottom: 4, boxShadow: `0 4px 0 0 ${p.line}` }, style]}>{children}</View>;
}

/** One row of a list: at least 64 px, with a line under it unless it is the last. */
export function RowI({ children, last, onPress, bg, style, accessibilityLabel, accessibilityRole, accessibilityState, minHeight = 64 }: { children: ReactNode; last?: boolean; onPress?: () => void; bg?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; accessibilityRole?: 'button' | 'radio' | 'switch' | 'link' | 'checkbox'; accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean; expanded?: boolean }; minHeight?: number }) {
  const p = kp();
  const base: ViewStyle = { minHeight, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: p.line, backgroundColor: bg };
  const { pressed, ...press } = usePressed();
  if (!onPress) return <View accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel} style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole={accessibilityRole ?? 'button'} accessibilityLabel={accessibilityLabel} accessibilityState={accessibilityState} onPress={onPress} {...press} style={[base, pressed ? { backgroundColor: p.halo } : null, style]}>
      {children}
    </Pressable>
  );
}

/** A section heading with something on the right (a link, a pill). */
export function Sect({ title, right, k = 'h3', style }: { title: string; right?: ReactNode; k?: TextKind; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, gap: 8 }, style]}>
      <T k={k} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
        {title}
      </T>
      {right}
    </View>
  );
}

/* ---------- forms ---------- */

/** A 52 px text field (96 px when `multiline`). */
export function Field({ style, multiline, ...rest }: TextInputProps) {
  const p = kp();
  return (
    <TextInput
      placeholderTextColor={p.mute}
      maxFontSizeMultiplier={1.3}
      multiline={multiline}
      {...rest}
      style={[{ height: multiline ? 96 : 52, paddingHorizontal: 14, paddingVertical: multiline ? 12 : 0, borderRadius: 16, borderWidth: 1.5, borderColor: p.field, backgroundColor: p.card, fontFamily: fontFamilyForWeight('400'), fontSize: 15, color: p.text, textAlignVertical: multiline ? 'top' : 'center' }, style]}
    />
  );
}

/** The search box: a magnifier and an input in a 52 px card-coloured field. Pass `onPress` to make the whole box a button. */
export function SearchBox({ onPress, right, style, placeholder, ...rest }: TextInputProps & { onPress?: () => void; right?: ReactNode }) {
  const p = kp();
  const box: ViewStyle = { height: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 8 };
  if (onPress) {
    return (
      <Pressable accessibilityRole="search" accessibilityLabel={placeholder} onPress={onPress} style={[box, style as StyleProp<ViewStyle>]}>
        <Icon name="search" size={24} color={p.mute} />
        <T k="b" color={p.mute} numberOfLines={1} style={{ flex: 1 }}>
          {placeholder}
        </T>
        {right}
      </Pressable>
    );
  }
  return (
    <View style={[box, style as StyleProp<ViewStyle>]}>
      <Icon name="search" size={24} color={p.mute} />
      <TextInput placeholder={placeholder} placeholderTextColor={p.mute} maxFontSizeMultiplier={1.3} accessibilityLabel={placeholder} {...rest} style={{ flex: 1, minWidth: 0, height: '100%', fontFamily: fontFamilyForWeight('400'), fontSize: 15, color: p.text, padding: 0 }} />
      {right}
    </View>
  );
}

/** A 52 × 32 switch. */
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        haptic.select();
        playEvent(on ? 'toggle.off' : 'toggle.on');
        onChange(!on);
      }}
      style={{ width: 52, height: 32, borderRadius: 999, backgroundColor: on ? K.blue : p.field, opacity: disabled ? 0.5 : 1, flexShrink: 0 }}
    >
      <View style={{ position: 'absolute', top: 4, left: on ? 24 : 4, width: 24, height: 24, borderRadius: 999, backgroundColor: '#ffffff' }} />
    </Pressable>
  );
}

/* ---------- answers ---------- */

export type AnsState = 'idle' | 'on' | 'ok' | 'no';
/** A quiz answer: a lettered key box and the answer text, in its idle, picked, right or wrong look. */
export function Ans({ k, label, state = 'idle', onPress, disabled, right, children, style, accessibilityLabel }: { k?: string; label?: string; state?: AnsState; onPress?: () => void; disabled?: boolean; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  const look = {
    idle: { bg: p.card, border: p.line, lip: p.line, kBg: p.track, kFg: p.sub },
    on: { bg: p.tint, border: K.blue, lip: K.blue, kBg: K.blue, kFg: '#ffffff' },
    ok: { bg: p.mintBg, border: K.mint, lip: K.mintEdge, kBg: K.mint, kFg: '#052e16' },
    no: { bg: p.roseBg, border: K.rose, lip: K.roseEdge, kBg: K.rose, kFg: '#3b0010' },
  }[state];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected: state !== 'idle', disabled: !!disabled }} disabled={disabled || !onPress} onPress={onPress} style={[{ marginBottom: 4 }, style]}>
      {({ pressed }) => (
        <View style={[{ minHeight: 60, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: look.border, backgroundColor: look.bg, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${look.lip}` }]}>
          {k ? (
            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: look.kBg, alignItems: 'center', justifyContent: 'center' }}>
              <T k="b" w="900" size={14} lh={18} color={look.kFg} maxFontSizeMultiplier={1.1}>
                {k}
              </T>
            </View>
          ) : null}
          {label !== undefined ? (
            <T k="b" w="700" size={16} lh={22} style={{ flex: 1, minWidth: 0 }}>
              {label}
            </T>
          ) : (
            <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
          )}
          {right}
        </View>
      )}
    </Pressable>
  );
}

/* ---------- sheets and bars ---------- */

/** The body of a bottom sheet: 28 px top corners, a grab handle, 20 px sides. Pads itself above the home indicator. */
export function SheetBody({ children, style, grab = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; grab?: boolean }) {
  const p = kp();
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: Math.max(24, insets.bottom + 8), borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card }, style]}>
      {grab ? <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} /> : null}
      {children}
    </View>
  );
}

/** The pinned bottom bar that holds a screen's main button. Use as `Screen`'s `footer` (which adds the safe-area padding). */
export function Foot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return <View style={[{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: 8, backgroundColor: p.bg, borderTopWidth: 1.5, borderTopColor: p.line }, style]}>{children}</View>;
}

/** A chat bubble: the other side's on the card colour, mine in blue. */
export function Bubble({ me, children, style }: { me?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <View
      style={[
        { paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1.5, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
        me ? { backgroundColor: K.blue, borderColor: K.blue, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 } : { backgroundColor: p.card, borderColor: p.line, borderBottomLeftRadius: 6, borderBottomRightRadius: 18 },
        style,
      ]}
    >
      {typeof children === 'string' ? <T color={me ? '#ffffff' : p.text}>{children}</T> : children}
    </View>
  );
}

/** A filled or outlined icon in a named ink (shorthand for the design's `ms fill c-primary` and friends). */
export function Ms({ name, size = 24, color, fill, style }: { name: string; size?: number; color?: string; fill?: boolean; style?: StyleProp<TextStyle> }) {
  return <Icon name={name} size={size} color={color ?? kp().text} fill={fill} style={style} />;
}
