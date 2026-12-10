import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { Ms, T } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { haptic } from '@/lib/haptics';

import { quiet } from './quiet';

/**
 * The tutor's buttons (canvas "Professor Ollie — full redesign"). `main` is Ollie's violet with the BoshPlus tactile lip
 * and sinks when pressed; `soft` is a flat outline. A picture (`art`) or a symbol (`icon`) can lead the label.
 * Pressable's style function drops styles here (NativeWind), so the pressed look is drawn by a child view.
 */
export function TutorButton({
  label,
  onPress,
  main,
  icon,
  art,
  trailing,
  disabled,
  busy,
  small,
  flex,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  main?: boolean;
  icon?: string;
  art?: ArtName;
  /** A symbol after the label (an arrow). */
  trailing?: string;
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const q = quiet();
  const off = disabled || busy;
  const fg = main && !disabled ? q.onAccent : disabled ? q.mute : q.text;
  const height = small ? 40 : 46;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[{ marginBottom: main ? 4 : 0 }, flex ? { flex: 1, minWidth: 0 } : null, style]}
    >
      {({ pressed }) => (
        <View
          style={[
            {
              height,
              paddingHorizontal: small ? 12 : 16,
              borderRadius: small ? 14 : 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            },
            main
              ? { backgroundColor: disabled ? q.line : q.accent }
              : { backgroundColor: pressed ? q.field : q.page, borderWidth: 1.5, borderColor: q.line },
            // A transform is always passed: one that comes and goes is cleared with null, which React Native rejects.
            { transform: [{ translateY: main && !disabled && pressed ? 3 : 0 }] },
            main && !disabled ? { boxShadow: `0 ${pressed ? 1 : 4}px 0 0 ${q.accentEdge}` } : null,
          ]}
        >
          {busy ? <ActivityIndicator size="small" color={fg} /> : art ? <ArtIcon name={art} size={small ? 20 : 22} /> : icon ? <Ms name={icon} size={small ? 18 : 20} color={main ? fg : q.sub} /> : null}
          <T w={main ? '800' : '700'} size={small ? 14 : 15} color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>
            {label}
          </T>
          {trailing ? <Ms name={trailing} size={small ? 18 : 20} color={fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** A block's or section's small label: an illustrated icon and an uppercase name in Ollie's colour. */
export function ArtLabel({ art, text, color, right }: { art?: ArtName; text: string; color?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
      {art ? <ArtIcon name={art} size={24} /> : null}
      <T k="tag" color={color ?? quiet().accentInk} style={{ letterSpacing: 0.7, flexShrink: 1, flex: right ? 1 : undefined }} numberOfLines={1}>
        {text.toUpperCase()}
      </T>
      {right}
    </View>
  );
}
