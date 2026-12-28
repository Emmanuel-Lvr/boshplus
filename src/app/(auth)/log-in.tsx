import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type TextInputInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { NETWORK_ERROR, TOO_MANY_ERROR } from '@/auth/errors';
import { useLogInController, type LogInStep } from '@/auth/useLogInController';
import { useSocialSignIn } from '@/auth/useSocialSignIn';
import { AuthField } from '@/components/auth/AuthField';
import { AuthProblem } from '@/components/auth/AuthMoments';
import { CodeStep } from '@/components/auth/CodeStep';
import { NewPasswordStep, ResetEmailStep, RestoreRows } from '@/components/auth/LogInSteps';
import { PasswordField } from '@/components/auth/PasswordField';
import { SocialButtons } from '@/components/auth/SocialButtons';
import { MailHero, ResetPathHero, RestoreHero } from '@/components/setup/AuthHeroes';
import { LoginCard } from '@/components/setup/LoginCard';
import { SetupFrame } from '@/components/setup/SetupFrame';
import { gamePicture } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { useShake } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { useStreak, useUserStore } from '@/store/user';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Log In (canvas rows "Log in: welcome back" and "Forgot password: three stops"): Ollie says hello, the streak waits
 * (only when this phone knows it), Google and Apple first, then email and password. A new phone gets a code; a forgotten
 * password is three stops on a little path; then the saved progress comes home.
 */
export default function LogInScreen() {
  const router = useRouter();
  const t = useT();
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
  const studiedToday = useUserStore((s) => s.lastActive === dayKey());
  const knownName = useUserStore((s) => (s.email ? s.name : ''));
  // A wrong password shakes the field once, and the card up top with it.
  const shake = useShake(!!account.error);
  // Counted while rendering (React's "state from a changed value" pattern), not in an effect.
  const [tries, setTries] = useState(0);
  // Digits typed into a code and the new password's lock level, for the pictures above those steps.
  const [digits, setDigits] = useState(0);
  const [strength, setStrength] = useState(0);
  const [seenStep, setSeenStep] = useState(account.step);
  if (account.step !== seenStep) {
    setSeenStep(account.step);
    setDigits(0);
    setStrength(0);
  }
  const [seenError, setSeenError] = useState(account.error);
  if (account.error !== seenError) {
    setSeenError(account.error);
    if (account.error) setTries(tries + 1);
  }
  // Restoring right after a new password: that screen says the password is saved.
  const lastStep = useRef<LogInStep>(account.step);
  const [fromReset, setFromReset] = useState(false);
  useEffect(() => {
    if (account.step === 'restoring' && lastStep.current === 'newPassword') setFromReset(true);
    lastStep.current = account.step;
  }, [account.step]);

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
    const failed = account.restoreFailed;
    const named = knownName && knownName !== 'Student' ? knownName : '';
    return (
      <SetupFrame
        step="restore"
        pose={failed ? images.offline : images.chest}
        eyebrow={failed ? t('auth.restore.failEyebrow') : fromReset ? t('auth.restore.newEyebrow') : named ? t('auth.restore.eyebrowName', { name: named }) : t('auth.restore.eyebrow')}
        title={failed ? [t('auth.restore.failT1'), t('auth.restore.failT2')] : fromReset ? [t('auth.restore.newT1'), t('auth.restore.newT2')] : [t('auth.restore.t1'), t('auth.restore.t2')]}
        body={failed ? t('auth.restore.failBody') : t('auth.restore.body')}
        hero={<RestoreHero failed={failed} />}
        cta={failed ? { label: t('auth.restore.retry'), on: true, onPress: account.retryRestore } : undefined}
      >
        {failed ? null : <RestoreRows />}
      </SetupFrame>
    );
  }

  if (account.step === 'code') {
    return (
      <SetupFrame step="verify" pose={images.locked} eyebrow={t('auth.code.eyebrow')} title={[t('auth.code.t1'), t('auth.code.t2')]} body={t('auth.code.body')} hero={<MailHero filled={digits} busy={account.busy} />} shake={tries}>
        <CodeStep
          email={account.email}
          busy={account.busy}
          error={account.error}
          submitLabel="Unlock my account"
          submitIcon="lock_open"
          onSubmit={account.verifyCode}
          onResend={account.resendCode}
          onBack={account.back}
          onProgress={setDigits}
          reason="Only you can open your email, so nobody else can log in to your XP and streak on their phone."
        />
      </SetupFrame>
    );
  }

  if (account.step === 'resetEmail') {
    return (
      <SetupFrame step="reset" pose={images.search} eyebrow={t('auth.reset1.eyebrow')} title={[t('auth.reset1.t1'), t('auth.reset1.t2')]} body={t('auth.reset1.body')} hero={<ResetPathHero at={1} />} shake={tries}>
        <ResetEmailStep initialEmail={email} busy={account.busy} error={account.error} onSubmit={account.sendResetCode} />
        <BackToLogIn onPress={account.back} />
      </SetupFrame>
    );
  }

  if (account.step === 'resetCode') {
    return (
      <SetupFrame step="reset" pose={images.mail} eyebrow={t('auth.reset2.eyebrow')} title={[t('auth.reset2.t1'), t('auth.reset2.t2')]} body={t('auth.reset2.body')} hero={<ResetPathHero at={2} />} shake={tries}>
        <CodeStep
          reason="Only someone who can open your email can change your password."
          hedge
          email={account.email}
          busy={account.busy}
          error={account.error}
          submitLabel="On to stop 3"
          onSubmit={account.verifyReset}
          onResend={account.resendReset}
          onBack={account.back}
          backLabel="Back to log in"
        />
      </SetupFrame>
    );
  }

  if (account.step === 'newPassword') {
    return (
      <SetupFrame step="reset" pose={images.thinking} eyebrow={t('auth.reset3.eyebrow')} title={[t('auth.reset3.t1'), t('auth.reset3.t2')]} body={t('auth.reset3.body')} hero={<ResetPathHero at={3} level={strength} />} shake={tries}>
        <NewPasswordStep busy={account.busy} error={account.error} onSubmit={account.saveNewPassword} onLevel={setStrength} />
      </SetupFrame>
    );
  }

  // A wrong email or password (not a lost connection or a short break): Ollie winces and the way to a new password shows.
  const wrong = !!account.error && account.error !== NETWORK_ERROR && account.error !== TOO_MANY_ERROR;
  return (
    <SetupFrame
      step="login"
      pose={wrong ? images.oops : images.wave}
      eyebrow={t('login.eyebrow')}
      title={wrong ? [t('login.wrong1'), t('login.wrong2')] : [t('login.t1'), t('login.t2')]}
      body={streak > 0 ? t(studiedToday ? 'login.bodyStreakDone' : 'login.bodyStreak', { n: streak }) : t('login.body')}
      hero={<LoginCard busy={account.busy} />}
      shake={tries}
    >
      <View className="gap-3">
        <SocialButtons social={social} disabled={account.busy} />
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
            invalid={wrong}
          />
        </Animated.View>
        <View className="items-end">
          <Pressable accessibilityRole="link" onPress={account.forgotPassword} hitSlop={8}>
            <Text variant="label-md" weight="900" className="text-primary">
              Forgot password?
            </Text>
          </Pressable>
        </View>

        {/* A wrong password gets the "Forgot it?" card below; only the short break carries the way to a new password itself. */}
        <AuthProblem error={account.error} onRetry={submit} action={account.error === TOO_MANY_ERROR ? { label: 'Not sure of the password? Make a new one', onPress: account.forgotPassword } : undefined} />

        <View className="pt-1">
          <TactileButton
            label={account.busy ? 'Logging in…' : wrong ? 'Try again' : 'Log in'}
            leadingIcon={wrong && !account.busy ? 'refresh' : undefined}
            trailingIcon={wrong || account.busy ? undefined : 'arrow_forward'}
            labelWeight="900"
            disabled={account.busy}
            onPress={submit}
          />
        </View>
        {missing && !ready ? (
          <Text variant="body-sm" weight="800" className="text-center text-error" accessibilityLiveRegion="polite">
            {missing}
          </Text>
        ) : null}
        {wrong ? <ForgotCard onPress={account.forgotPassword} /> : null}
      </View>

      <View className="flex-row items-center justify-center pt-2">
        <Text variant="body-md" className="text-on-surface-variant">
          New here?
        </Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Create an account" onPress={createAccount} hitSlop={8}>
          <Text variant="body-md" weight="900" className="ml-1.5 text-primary">
            Create your player card
          </Text>
        </Pressable>
      </View>
    </SetupFrame>
  );
}

/** "Forgot it? Make a new one": the way to a new password, after a wrong one. */
function ForgotCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Forgot it? Make a new password" onPress={onPress}>
      {({ pressed }) => (
        <View
          className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest p-3.5"
          style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'], transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['surface-container-highest']}` }}
        >
          <Image source={gamePicture('lock')} contentFit="contain" style={{ width: 40, height: 40 }} accessible={false} />
          <View className="min-w-0 flex-1">
            <Text variant="label-lg">Forgot it? Make a new one</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              Three quick stops. Your XP and streak stay safe.
            </Text>
          </View>
          <Icon name="chevron_right" size={22} color={colors.primary} />
        </View>
      )}
    </Pressable>
  );
}

function BackToLogIn({ onPress }: { onPress: () => void }) {
  return (
    <View className="items-center pt-6">
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
        <Text variant="label-md" weight="800" className="text-on-surface-variant">
          Back to log in
        </Text>
      </Pressable>
    </View>
  );
}
