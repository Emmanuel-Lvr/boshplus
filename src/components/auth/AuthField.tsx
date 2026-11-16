import { useState, type ReactNode, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors, FONT_SCALE_CAP } from '@/theme';

export interface AuthFieldProps extends TextInputProps {
  label: string;
  /** Read out by screen readers but not drawn: the icon and placeholder say what the field is. */
  hideLabel?: boolean;
  /** Material Symbols name shown on the left. */
  icon: string;
  /** Replaces the right side (for example the show/hide password button). */
  right?: ReactNode;
  /** Shows a tick on the right (for example a well-formed email address). */
  valid?: boolean;
  /** A short line under the field. With `invalid` it is the problem, in the error colour; otherwise a quiet hint. */
  hint?: string | null;
  /** Outlines the field in the error colour (while it is not being typed in). */
  invalid?: boolean;
  /** Lets the screen move the cursor here (the keyboard's Next button). */
  inputRef?: Ref<TextInputInstance>;
  radius?: number;
  height?: number;
}

/**
 * Text field of the sign-in screens: white, 16px corners, a soft outline, and while focused the design system's
 * "selected" look (a 2px blue outline with a lavender ring around it).
 */
export function AuthField({ label, hideLabel = false, icon, right, valid = false, hint, invalid = false, inputRef, radius = 16, height = 54, onFocus, onBlur, ...input }: AuthFieldProps) {
  const [focused, setFocused] = useState(false);
  const accessory = right ?? (valid ? <DoneBadge /> : null);
  return (
    <View className="gap-1.5">
      {hideLabel ? null : (
        <Text variant="label-md" weight="800" className="px-1">
          {label}
        </Text>
      )}
      <View
        className="justify-center bg-surface-container-lowest"
        style={{
          borderRadius: radius,
          borderWidth: 2,
          borderColor: focused ? colors['primary-container'] : invalid ? colors.error : colors['outline-variant'],
          boxShadow: focused ? `0 0 0 4px ${colors['primary-fixed']}` : '0 0 0 0 transparent',
        }}
      >
        <View className="absolute left-4" pointerEvents="none">
          <Icon name={icon} size={20} color={colors['on-surface-variant']} />
        </View>
        <TextInput
          ref={inputRef}
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          accessibilityLabel={label}
          accessibilityHint={hint ?? undefined}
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
            height: height - 4,
            paddingLeft: 46,
            paddingRight: accessory ? 50 : 16,
            borderRadius: radius,
            fontFamily: 'NunitoSans_500Medium',
            fontSize: 15,
            color: colors['on-surface'],
          }}
        />
        {accessory ? <View className="absolute right-3">{accessory}</View> : null}
      </View>
      {hint ? (
        <View className="flex-row items-center gap-1.5 px-1">
          {invalid ? <Icon name="error" size={15} color={colors.error} /> : null}
          <Text variant="body-sm" weight={invalid ? '800' : '500'} className={invalid ? 'text-error' : 'text-on-surface-variant'}>
            {hint}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The green "done" tick on a field that is filled in correctly: a small game piece that pops in. */
export function DoneBadge() {
  return (
    <PopIn>
      <View accessible accessibilityLabel="Done" className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: '#22C55E', boxShadow: '0 2px 0 0 #16A34A' }}>
        <Icon name="check" size={16} color="#06331a" />
      </View>
    </PopIn>
  );
}
