import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

import { AuthField } from './AuthField';
import { ErrorBanner } from './ErrorBanner';
import { PasswordField } from './PasswordField';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Forgotten password, step 1: where to send the code. */
export function ResetEmailStep({ initialEmail, busy, error, onSubmit }: { initialEmail: string; busy: boolean; error: string | null; onSubmit: (email: string) => void }) {
  const [email, setEmail] = useState(initialEmail);
  const ready = EMAIL.test(email.trim());
  return (
    <View className="gap-4">
      <Text variant="body-md" className="text-center text-on-surface-variant">
        Enter your email and we will send you a code to choose a new password.
      </Text>
      <AuthField
        label="Email address"
        icon="mail"
        placeholder="Enter your email address"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        onSubmitEditing={() => ready && !busy && onSubmit(email)}
      />
      <ErrorBanner message={error} />
      <TactileButton label={busy ? 'Sending...' : 'Send code'} radius={12} labelWeight="800" disabled={!ready || busy} onPress={() => onSubmit(email)} />
    </View>
  );
}

/** Forgotten password, last step: the new password (typed twice). Signs the student in when it is saved. */
export function NewPasswordStep({ busy, error, onSubmit }: { busy: boolean; error: string | null; onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const mismatch = confirm.length > 0 && password !== confirm;
  const ready = password.length >= 8 && password === confirm;
  return (
    <View className="gap-4">
      <Text variant="body-md" className="text-center text-on-surface-variant">
        Code accepted. Choose a new password (at least 8 characters).
      </Text>
      <PasswordField label="New password" placeholder="Choose a new password" value={password} onChangeText={setPassword} textContentType="newPassword" />
      <View className="gap-1">
        <PasswordField label="Confirm password" icon="lock_reset" placeholder="Type it again" value={confirm} onChangeText={setConfirm} textContentType="newPassword" onSubmitEditing={() => ready && !busy && onSubmit(password)} />
        {mismatch ? (
          <Text variant="body-sm" className="px-1 text-error">
            Passwords do not match
          </Text>
        ) : null}
      </View>
      <ErrorBanner message={error} />
      <TactileButton label={busy ? 'Saving...' : 'Save and log in'} radius={12} labelWeight="800" disabled={!ready || busy} onPress={() => onSubmit(password)} />
    </View>
  );
}

/** Shown right after logging in, while the student's saved progress arrives from their account. */
export function RestoringStep({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (failed) {
    return (
      <View className="items-center gap-4 py-6">
        <Text variant="headline-sm" className="text-center">
          You are logged in
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          We could not reach your saved progress. Check your internet connection and try again.
        </Text>
        <TactileButton label="Try again" radius={12} labelWeight="800" onPress={onRetry} />
      </View>
    );
  }
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Restoring your progress" className="items-center gap-4 py-10">
      <ActivityIndicator size="large" color={colors.primary} />
      <Text variant="headline-sm" className="text-center">
        Restoring your progress...
      </Text>
      <Text variant="body-md" className="text-center text-on-surface-variant">
        Your XP, streak and mistakes are coming back from your account.
      </Text>
    </View>
  );
}
