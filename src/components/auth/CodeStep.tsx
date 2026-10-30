import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';

import { AuthField } from './AuthField';
import { ErrorBanner } from './ErrorBanner';

const RESEND_AFTER_SECONDS = 30;

interface CodeStepProps {
  /** Where the code was sent. */
  email: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (code: string) => void;
  /** Asks for a new code. */
  onResend: () => void;
  /** Goes back to fix the email address (or to leave the step). */
  onBack: () => void;
  backLabel?: string;
  /** For a password reset: say "if there is an account" rather than claiming a code was sent, so the screen never confirms who has one. */
  hedge?: boolean;
}

/** "Enter the 6-digit code we emailed you": the same step for confirming a new account, a new phone, and a password reset. */
export function CodeStep({ email, busy, error, submitLabel, onSubmit, onResend, onBack, backLabel = 'Use a different email', hedge }: CodeStepProps) {
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_AFTER_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  const ready = code.trim().length >= 6;
  const resend = () => {
    setCode('');
    setSecondsLeft(RESEND_AFTER_SECONDS);
    onResend();
  };

  return (
    <View className="gap-4">
      <Text variant="body-md" className="text-center text-on-surface-variant">
        {hedge ? 'If there is an account for ' : 'We sent a 6-digit code to '}
        <Text variant="body-md" weight="800">
          {email}
        </Text>
        {hedge ? ', we sent it a 6-digit code' : ''}. It can take a minute to arrive; check your spam folder too.
      </Text>

      <AuthField
        label="Code"
        icon="pin"
        placeholder="6-digit code"
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoCorrect={false}
        maxLength={6}
        onSubmitEditing={() => ready && !busy && onSubmit(code)}
      />

      <ErrorBanner message={error} />

      <TactileButton label={busy ? 'Checking...' : submitLabel} radius={12} labelWeight="800" disabled={!ready || busy} onPress={() => onSubmit(code)} />

      <View className="items-center gap-3 pt-1">
        <Pressable accessibilityRole="button" disabled={secondsLeft > 0 || busy} onPress={resend} hitSlop={8}>
          <Text variant="label-md" className={secondsLeft > 0 || busy ? 'text-outline' : 'text-primary'}>
            {secondsLeft > 0 ? `Send a new code in ${secondsLeft}s` : 'Resend code'}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8}>
          <Text variant="label-md" className="text-on-surface-variant">
            {backLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
