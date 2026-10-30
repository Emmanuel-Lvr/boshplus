import { useState } from 'react';
import { Pressable } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { colors } from '@/theme';

import { AuthField, type AuthFieldProps } from './AuthField';

/** A password box with the show/hide eye. Hidden by default. */
export function PasswordField({ icon = 'lock', ...props }: Omit<AuthFieldProps, 'secureTextEntry' | 'right' | 'icon'> & { icon?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <AuthField
      {...props}
      icon={icon}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} onPress={() => setShown((v) => !v)} hitSlop={8} className="h-9 w-9 items-center justify-center">
          <Icon name={shown ? 'visibility_off' : 'visibility'} size={20} color={colors['on-surface-variant']} />
        </Pressable>
      }
    />
  );
}
