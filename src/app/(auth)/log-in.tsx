import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { accountsEnabled } from '@/auth/config';
import { useLogInController } from '@/auth/useLogInController';
import { AuthField } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, OrDivider } from '@/components/auth/AuthScreen';
import { CodeStep } from '@/components/auth/CodeStep';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { NewPasswordStep, ResetEmailStep, RestoringStep } from '@/components/auth/LogInSteps';
import { PasswordField } from '@/components/auth/PasswordField';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useStreak } from '@/store/user';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LogInScreen() {
  const router = useRouter();
  const streak = useStreak();
  const account = useLogInController();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const ready = EMAIL.test(email.trim()) && password.length > 0;
  const submit = () => {
    if (ready && !account.busy) account.logIn(email, password);
  };

  const createAccount = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'));

  if (account.step === 'restoring') {
    return (
      <AuthScreen label="Sign In">
        <AuthHero title="Welcome back 👋" subtitle="Getting everything ready for you" />
        <RestoringStep failed={account.restoreFailed} onRetry={account.retryRestore} />
      </AuthScreen>
    );
  }

  if (account.step === 'code') {
    return (
      <AuthScreen label="Sign In">
        <AuthHero title="Check your email" subtitle="This is a new device, so we need to make sure it is you" />
        <CodeStep email={account.email} busy={account.busy} error={account.error} submitLabel="Confirm and log in" onSubmit={account.verifyCode} onResend={account.resendCode} onBack={account.back} backLabel="Back to log in" />
      </AuthScreen>
    );
  }

  if (account.step === 'resetEmail') {
    return (
      <AuthScreen label="Reset Password">
        <AuthHero title="Forgot your password?" subtitle="It happens to everyone" />
        <ResetEmailStep initialEmail={email} busy={account.busy} error={account.error} onSubmit={account.sendResetCode} />
        <BackToLogIn onPress={account.back} />
      </AuthScreen>
    );
  }

  if (account.step === 'resetCode') {
    return (
      <AuthScreen label="Reset Password">
        <AuthHero title="Check your email" subtitle="Then you can choose a new password" />
        <CodeStep hedge email={account.email} busy={account.busy} error={account.error} submitLabel="Continue" onSubmit={account.verifyReset} onResend={account.resendReset} onBack={account.back} backLabel="Back to log in" />
      </AuthScreen>
    );
  }

  if (account.step === 'newPassword') {
    return (
      <AuthScreen label="Reset Password">
        <AuthHero title="New password" subtitle="Almost done" />
        <NewPasswordStep busy={account.busy} error={account.error} onSubmit={account.saveNewPassword} />
      </AuthScreen>
    );
  }

  // Placeholder sign-in, used only when the app has no account service key: there is nothing real to check against.
  const social = (provider: string) => Alert.alert(`${provider} sign-in`, `${provider} sign-in arrives with the account service. For now, log in with your email.`);
  // No Apple credential is checked. Someone who has already set up BoshPlus on this device keeps their exam path; a fresh
  // device gets GCE Advanced Level (the path with the most content) so they can reach Home straight away.
  const apple = () => {
    const academic = useAcademicStore.getState();
    if (!academic.profile) academic.commit({ path: 'GCE_AL', subjects: [] });
    useSessionStore.getState().signIn();
    router.replace('/(tabs)');
  };

  return (
    <AuthScreen label="Sign In">
      <AuthHero title="Welcome back 👋" subtitle="Ready to continue your study streak?" />

      <View className="gap-4">
        <AuthField
          label="Email address"
          icon="mail"
          radius={16}
          height={54}
          placeholder="Enter your email address"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
        />
        <View className="gap-1">
          <PasswordField label="Password" radius={16} height={54} placeholder="Enter your password" value={password} onChangeText={setPassword} textContentType="password" onSubmitEditing={submit} />
          <View className="items-end pt-1">
            <Pressable accessibilityRole="link" onPress={account.forgotPassword} hitSlop={8}>
              <Text variant="label-md" className="text-primary">
                Forgot password?
              </Text>
            </Pressable>
          </View>
        </View>

        <ErrorBanner message={account.error} />

        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !ready, busy: account.busy }} disabled={!ready || account.busy} onPress={submit} className="pt-2">
          {({ pressed }) => (
            <View
              className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl"
              style={{
                backgroundColor: !ready ? colors['surface-container-high'] : colors.primary,
                transform: [{ translateY: pressed ? 4 : 0 }],
                boxShadow: pressed || !ready ? '0 0 0 0 transparent' : '0 4px 0 0 #2741D9',
              }}
            >
              <Text variant="label-lg" className={!ready ? 'text-outline' : 'text-on-primary'}>
                {account.busy ? 'Logging in...' : 'Log in'}
              </Text>
              {account.busy ? <ActivityIndicator color={colors['on-primary']} /> : <Icon name="arrow_forward" size={20} color={!ready ? colors.outline : colors['on-primary']} />}
            </View>
          )}
        </Pressable>
      </View>

      {accountsEnabled ? null : (
        <>
          <OrDivider />
          <View className="gap-3">
            <Pressable accessibilityRole="button" accessibilityLabel="Continue with Apple" onPress={apple}>
              {({ pressed }) => (
                <View className="h-[52px] flex-row items-center justify-center gap-3 rounded-2xl" style={{ backgroundColor: '#191930', transform: [{ translateY: pressed ? 2 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : '0 3px 0 0 #0b0b16' }}>
                  <AppleMark />
                  <Text variant="label-md" style={{ color: '#ffffff' }}>
                    Continue with Apple
                  </Text>
                </View>
              )}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Continue with Google" onPress={() => social('Google')}>
              {({ pressed }) => (
                <View className="h-[52px] flex-row items-center justify-center gap-3 rounded-2xl bg-surface-container-lowest" style={{ transform: [{ translateY: pressed ? 2 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : `0 3px 0 0 ${colors['outline-variant']}` }}>
                  <GoogleMark />
                  <Text variant="label-md">Continue with Google</Text>
                </View>
              )}
            </Pressable>
          </View>
        </>
      )}

      <View className="mt-6 flex-row items-center gap-3 rounded-2xl bg-surface-container-low p-3">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-secondary-container">
          <Icon name="local_fire_department" size={20} color={colors['on-secondary-container']} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" numberOfLines={1}>
            {streak > 0 ? `Protect your ${streak}-day study streak!` : 'Start a study streak today!'}
          </Text>
          <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
            {streak > 0 ? 'Log in to keep your daily XP multiplier active.' : 'Log in and finish a quiz to begin one.'}
          </Text>
        </View>
      </View>

      <View className="mt-8 flex-row items-center justify-center">
        <Text variant="body-md" className="text-on-surface-variant">
          Don&apos;t have an account?
        </Text>
        <Pressable accessibilityRole="link" onPress={createAccount} hitSlop={8}>
          <Text variant="headline-sm" className="ml-1 text-primary">
            Create account
          </Text>
        </Pressable>
      </View>
    </AuthScreen>
  );
}

function BackToLogIn({ onPress }: { onPress: () => void }) {
  return (
    <View className="items-center pt-6">
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
        <Text variant="label-md" className="text-on-surface-variant">
          Back to log in
        </Text>
      </Pressable>
    </View>
  );
}
