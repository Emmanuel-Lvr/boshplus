import { useState, type ReactNode } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors, FONT_SCALE_CAP } from '@/theme';

export interface AuthFieldProps extends TextInputProps {
  label: string;
  /** Material Symbols name shown on the left. */
  icon: string;
  /** Replaces the right side (for example the show/hide password button). */
  right?: ReactNode;
  radius?: number;
  height?: number;
}

/** Text field from the Stitch auth screens: white pill, left icon, 2px primary ring while focused. */
export function AuthField({ label, icon, right, radius = 12, height = 52, onFocus, onBlur, ...input }: AuthFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-1.5">
      <Text variant="label-md" weight="800">
        {label}
      </Text>
      <View
        className="justify-center bg-surface-container-lowest"
        style={{ borderRadius: radius, boxShadow: focused ? `0 0 0 2px ${colors['primary-container']}` : '0 1px 2px rgba(0,0,0,0.05)' }}
      >
        <View className="absolute left-4" pointerEvents="none">
          <Icon name={icon} size={20} color={colors['on-surface-variant']} />
        </View>
        <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={colors.outline}
          style={{
            height,
            paddingLeft: 46,
            paddingRight: right ? 50 : 16,
            borderRadius: radius,
            fontFamily: 'NunitoSans_500Medium',
            fontSize: 15,
            color: colors['on-surface'],
          }}
        />
        {right ? <View className="absolute right-3">{right}</View> : null}
      </View>
    </View>
  );
}
