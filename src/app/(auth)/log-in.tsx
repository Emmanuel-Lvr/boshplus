import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View, type TextInputInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { useLogInController } from '@/auth/useLogInController';
import { useSocialSignIn } from '@/auth/useSocialSignIn';
import { AuthField } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, HeroChip } from '@/components/auth/AuthScreen';
import { FlameMark, StreakStrip } from '@/components/auth/StreakStrip';
import { useShake } from '@/components/ui/motion';
import { dayKey } from '@/lib/progress';
import { CodeStep } from '@/components/auth/CodeStep';
import { ErrorBanner, OfflineCard } from '@/components/auth/ErrorBanner';
import { NETWORK_ERROR } from '@/auth/errors';
import { NewPasswordStep, ResetEmailStep, RestoringStep } from '@/components/auth/LogInSteps';
import { PasswordField } from '@/components/auth/PasswordField';
import { SocialButtons } from '@/components/auth/SocialButtons';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useStreak, useUserStore } from '@/store/user';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LogInScreen() {
  const router = useRouter();
  const streak = useStreak();
  const account = useLogInController();
  // Google or Apple signs the account in; the 'restoring' step below then brings back its saved progress.
  const social = useSocialSignIn(() => {});
  // The email this phone last used, so a returning student only types the password.
  const [email, setEmail] = useState(() => useUserStore.getState().email ?? '');
  const [password, setPassword] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const passwordInput = useRef<TextInputInstance>(null);
  const emailInput = useRef<TextInputInstance>(null);
  // Tapping Log In before both boxes are filled: say what is missing and put the cursor there.
  const [missing, setMissing] = useState<string | null>(null);
  const emailProblem = emailTouched && email.trim().length > 0 && !EMAIL.test(email.trim());
  // The streak is shown only when this phone already knows it (a new phone or a new student never sees a made-up one).
  const studiedToday = useUserStore((s) => s.lastActive === dayKey());
  // A wrong password shakes the field once.
  const shake = useShake(!!account.error);

  const ready = EMAIL.test(email.trim()) && password.length > 0;
  const submit = () => {
    if (account.busy) return;
    if (!EMAIL.test(email.trim())) {
      haptic.warning();
      setEmailTouched(true);
      setMissing(email.trim() ? 'Check your email address.' : 'Enter your email address first.');
      emailInput.current?.focus();
      return;
    }
    if (!password) {
      haptic.warning();
      setMissing('Enter your password to log in.');
      passwordInput.current?.focus();
      return;
    }
    setMissing(null);
    haptic.tap();
    account.logIn(email, password);
  };

  const createAccount = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'));

  if (account.step === 'restoring') {
    return (
      <AuthScreen label="Log in">
        <AuthHero title="Welcome back" subtitle="Getting everything ready for you" />
        <RestoringStep failed={account.restoreFailed} onRetry={account.retryRestore} />
      </AuthScreen>
    );
  }

  if (account.step === 'code') {
    return (
      <AuthScreen label="Verify it's you">
        <AuthHero pose="mail" title="Check your email">
          <HeroChip icon="key" iconColor={colors.tertiary} label="SECRET CODE" />
        </AuthHero>
        <CodeStep
          email={account.email}
          busy={account.busy}
          error={account.error}
          submitLabel="Unlock my account"
          submitIcon="lock"
          onSubmit={account.verifyCode}
          onResend={account.resendCode}
          onBack={account.back}
          reason="This is a new phone for your account, so Ollie checks it's really you."
        />
      </AuthScreen>
    );
  }

  if (account.step === 'resetEmail') {
    return (
      <AuthScreen label="Reset password">
        <AuthHero title="Forgot your password?" subtitle="It happens to everyone" />
        <ResetEmailStep initialEmail={email} busy={account.busy} error={account.error} onSubmit={account.sendResetCode} />
        <BackToLogIn onPress={account.back} />
      </AuthScreen>
    );
  }

  if (account.step === 'resetCode') {
    return (
      <AuthScreen label="Reset password">
        <AuthHero pose="mail" title="Check your email" subtitle="Then you can choose a new password" />
        <CodeStep reason="Only someone who can open your email can change your password." hedge email={account.email} busy={account.busy} error={account.error} submitLabel="Continue" onSubmit={account.verifyReset} onResend={account.resendReset} onBack={account.back} backLabel="Back to log in" />
      </AuthScreen>
    );
  }

  if (account.step === 'newPassword') {
    return (
      <AuthScreen label="Reset password">
        <AuthHero title="New password" subtitle="Almost done" />
        <NewPasswordStep busy={account.busy} error={account.error} onSubmit={account.saveNewPassword} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen label="Log in">
      <AuthHero
        title="Welcome back"
        subtitle={streak > 0 ? 'Log in to keep your streak alive.' : 'Log in and your progress comes back.'}
        bubble={account.error ? "Hmm, let's try that again." : streak > 0 ? 'I missed you!' : 'Hello again!'}
      />
      {streak > 0 ? <StreakStrip streak={streak} studiedToday={studiedToday} /> : null}

      <View className="gap-3">
        <AuthField
          inputRef={emailInput}
          label="Email address"
          hideLabel
          icon="mail"
          placeholder="Email address"
          value={email}
          valid={EMAIL.test(email.trim())}
          invalid={emailProblem}
          hint={emailProblem ? 'Check your email address.' : null}
          onChangeText={setEmail}
          onBlur={() => setEmailTouched(true)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordInput.current?.focus()}
        />
        <Animated.View style={shake}>
        <PasswordField
          inputRef={passwordInput}
          label="Password"
          hideLabel
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={submit}
          invalid={!!account.error}
        />
        </Animated.View>
        <View className="items-end">
          <Pressable accessibilityRole="link" onPress={account.forgotPassword} hitSlop={8}>
            <Text variant="label-md" weight="800" className="text-primary">
              Forgot password?
            </Text>
          </Pressable>
        </View>

        {account.error === NETWORK_ERROR ? (
          <OfflineCard onRetry={submit} />
        ) : (
          <ErrorBanner message={account.error} action={account.error ? { label: 'Forgot password?', onPress: account.forgotPassword } : undefined} />
        )}

        <Pressable accessibilityRole="button" accessibilityState={{ busy: account.busy }} disabled={account.busy} onPress={submit} className="pt-1">
          {({ pressed }) => (
            <View
              className="h-[56px] flex-row items-center justify-center gap-2 overflow-hidden rounded-2xl bg-primary-container"
              style={{ transform: [{ translateY: pressed ? 5 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : '0 5px 0 0 #2741D9' }}
            >
              <Shine />
              <Text variant="label-lg" className="text-on-primary" style={{ fontSize: 17 }}>
                {account.busy ? 'Logging in...' : 'Log in'}
              </Text>
              {account.busy ? <ActivityIndicator color={colors['on-primary']} /> : <FlameMark size={20} color="#FFC93C" />}
            </View>
          )}
        </Pressable>
        {missing && !ready ? (
          <Text variant="body-sm" weight="800" className="text-center text-error" accessibilityLiveRegion="polite">
            {missing}
          </Text>
        ) : null}
        {account.busy ? (
          <Text variant="body-sm" className="text-center text-on-surface-variant">
            Bringing back your progress, one moment.
          </Text>
        ) : null}
      </View>

      <SocialButtons social={social} disabled={account.busy} />

      <View className="mt-auto flex-row items-center justify-center pt-8">
        <Text variant="body-md" className="text-on-surface-variant">
          New here?
        </Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Create an account" onPress={createAccount} hitSlop={8}>
          <Text variant="body-md" weight="900" className="ml-1.5 text-primary">
            Start your quest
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

/** A soft light that sweeps across the Log In button every few seconds, starting just after the screen opens. */
function Shine() {
  const calm = useReducedMotion();
  const x = useSharedValue(-160);
  useEffect(() => {
    // Sweeps across, waits, and comes round again (every few seconds) while the screen is open.
    if (!calm)
      x.value = withDelay(
        900,
        withRepeat(withSequence(withTiming(460, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withDelay(2600, withTiming(-160, { duration: 0 }))), -1, false),
      );
  }, [calm, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { skewX: '-20deg' }] }));
  if (calm) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 120 }, style]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}
