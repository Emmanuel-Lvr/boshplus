import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, game, isDark, type FontWeight } from '@/theme';

import { Btn } from '@/components/kit';

import { Icon } from './Icon';
import { Text } from './Text';

export type TactileTone = 'primary' | 'pill' | 'tertiary' | 'reward' | 'success' | 'outline' | 'soft';
export type TactileSize = 'lg' | 'md' | 'sm';

interface ToneSpec {
  bg: string;
  fg: string;
  edge: string;
  border?: string;
}

/** Edge colours are the darker shade drawn as `shadow-[0_4px_0_0_…]` in the Stitch screens. */
const tones = (): Record<TactileTone, ToneSpec> => ({
  primary: { bg: colors['primary-container'], fg: colors['on-primary'], edge: isDark() ? '#2741d9' : colors.primary },
  pill: { bg: colors.primary, fg: colors['on-primary'], edge: isDark() ? '#3d5afe' : colors['on-primary-fixed'] },
  tertiary: { bg: colors.tertiary, fg: colors['on-tertiary'], edge: isDark() ? '#5e25e1' : colors['on-tertiary-fixed-variant'] },
  reward: { bg: game.yellow, fg: game.ink, edge: game['yellow-edge'] },
  success: { bg: game.mint, fg: colors['on-primary'], edge: game['mint-edge'] },
  outline: { bg: colors['surface-container-lowest'], fg: colors['primary-container'], edge: game.line, border: game.line },
  soft: { bg: colors['surface-container'], fg: colors.primary, edge: colors['outline-variant'] },
});

const SIZES: Record<TactileSize, { height: number; radius: number; edge: number; px: number }> = {
  lg: { height: 52, radius: 16, edge: 4, px: 16 },
  md: { height: 48, radius: 12, edge: 4, px: 16 },
  sm: { height: 40, radius: 9999, edge: 3, px: 20 },
};

export interface TactileButtonProps {
  label: string;
  onPress?: () => void;
  tone?: TactileTone;
  size?: TactileSize;
  /** Material Symbols name rendered after the label (e.g. `arrow_forward`). */
  trailingIcon?: string;
  leadingIcon?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Label weight; Stitch uses black (900) for primary CTAs and bold (700) on secondary ones. */
  labelWeight?: FontWeight;
  /** Overrides for screens where Stitch uses a one-off shade (e.g. the green "Continue" bar). */
  bgColor?: string;
  fgColor?: string;
  /** Height override in px (Stitch uses 52 / 48 / 44 / 40 depending on context). */
  height?: number;
  edgeColor?: string;
  /** Height of the bottom edge in px (defaults per size). */
  edgeSize?: number;
  /** Corner radius override (Stitch mixes 12 and 16 on same-height buttons). */
  radius?: number;
  /** Shrink the button to its content width next to a flexible sibling. */
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function TactileButton({
  label,
  onPress,
  tone = 'primary',
  size = 'lg',
  trailingIcon,
  leadingIcon,
  disabled,
  fullWidth = true,
  labelWeight = '900',
  bgColor,
  fgColor,
  height,
  edgeColor,
  edgeSize,
  radius,
  flex,
  style,
}: TactileButtonProps) {
  // Without a one-off colour or size, a button is the kit's button (the redesign's look); the overrides keep the old drawing.
  if (!bgColor && !fgColor && !edgeColor && !height && !edgeSize && !radius) {
    const kitTone = tone === 'tertiary' ? 'violet' : tone === 'reward' ? 'gold' : tone === 'success' ? 'mint' : tone === 'outline' ? 'ghost' : tone === 'soft' ? 'soft' : 'primary';
    return (
      <Btn
        label={label}
        tone={kitTone}
        sm={size === 'sm'}
        icon={leadingIcon}
        trailingIcon={trailingIcon}
        disabled={disabled}
        flex={flex}
        onPress={onPress}
        style={[flex ? null : fullWidth ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style] as StyleProp<ViewStyle>}
      />
    );
  }
  const base = tones()[tone];
  const t: ToneSpec = disabled
    ? { bg: game.line, fg: game['ink-disabled'], edge: '#CBD0E2' }
    : { ...base, bg: bgColor ?? base.bg, fg: fgColor ?? base.fg, edge: edgeColor ?? base.edge };
  const s = { ...SIZES[size], edge: edgeSize ?? SIZES[size].edge, radius: radius ?? SIZES[size].radius, height: height ?? SIZES[size].height };
  const iconSize = size === 'sm' ? 16 : 20;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
      style={[flex ? { flex: 1 } : fullWidth ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }, style]}
    >
      {({ pressed }) => (
        <View
          style={{
            height: s.height,
            borderRadius: s.radius,
            paddingHorizontal: s.px,
            backgroundColor: t.bg,
            borderWidth: t.border ? 2 : 0,
            borderColor: t.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            // Pressed: the button sinks by its edge height and the edge disappears.
            transform: [{ translateY: pressed ? s.edge : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 ${s.edge}px 0 0 ${t.edge}`,
          }}
        >
          {leadingIcon ? <Icon name={leadingIcon} size={iconSize} color={t.fg} /> : null}
          <Text variant={size === 'sm' ? 'label-md' : 'label-lg'} weight={labelWeight} className="tracking-wide" style={{ color: t.fg }}>
            {label}
          </Text>
          {trailingIcon ? <Icon name={trailingIcon} size={iconSize} color={t.fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}
