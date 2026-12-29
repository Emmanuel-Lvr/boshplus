import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View, type TextInputInstance } from 'react-native';

import { pathInfo } from '@/academic';
import { accountsEnabled } from '@/auth/config';
import { EMAIL_TAKEN_ERROR } from '@/auth/errors';
import { signOutStudent } from '@/auth/signout';
import { useSignUpController } from '@/auth/useSignUpController';
import { images } from '@/assets';
import { useSocialSignIn } from '@/auth/useSocialSignIn';
import { AuthField, DoneBadge } from '@/components/auth/AuthField';
import { AuthProblem, EmailTakenSheet } from '@/components/auth/AuthMoments';
import { AuthHero, AuthScreen } from '@/components/auth/AuthScreen';
import { CodeStep } from '@/components/auth/CodeStep';
import { PasswordField } from '@/components/auth/PasswordField';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { PlayerCard } from '@/components/auth/PlayerCard';
import { MailHero } from '@/components/setup/AuthHeroes';
import { SetupFrame } from '@/components/setup/SetupFrame';
import { SocialButtons } from '@/components/auth/SocialButtons';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { FriendInviteLink } from '@/components/invite/FriendInviteLink';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';
import { useAcademicStore } from '@/store/academic';
import { useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Account creation, the last stop of the setup quest (canvas row "Sign up: build your player card"). The student's player
 * card fills in as they type: their name, their exam, the XP waiting. With accounts switched on it makes the real
 * account and confirms the email with a code; the profile, setup XP and sign-in are saved only once that has worked
 * (see useSignUpController), then "You’re in!" opens.
 */
export default function SignUpScreen() {
  const router = useRouter();
  const t = useT();
  const setupXp = useSetupXp();
  const draftPath = useDraftPath();
  const savedPath = useAcademicStore((s) => s.profile?.path ?? null);
  // The avatar chosen in setup, else the one this phone already has.
  const setupAvatar = useOnboardingStore((s) => s.avatar);
  const savedAvatar = useUserStore((s) => s.avatar);
  const avatar = setupAvatar ?? savedAvatar;
  const account = useSignUpController();
  // A new Google or Apple account lands on "You’re signed in" (name and terms) below. An account that already existed is
  // sent to log-in, which restores its saved progress instead of replacing it with this setup's answers.
  const social = useSocialSignIn((outcome) => {
    if (outcome === 'existing') router.replace('/(auth)/log-in');
  });
  // Untouched, the name field shows the name the Google or Apple account already has.
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? account.signedInName ?? '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  // Digits typed into the email code, for the letter's slots in the picture above.
  const [digits, setDigits] = useState(0);
  const [emailTouched, setEmailTouched] = useState(false);
  // The "We’ve met before!" sheet, until the student picks another email.
  const [takenClosed, setTakenClosed] = useState(false);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);

  // An account needs an academic path. Someone who lands here without one (and has none saved on this device) starts onboarding.
  const path = draftPath ?? savedPath;
  if (!path) return <Redirect href="/(auth)/journey" />;
  const exam = pathInfo(path).short;

  const finishingSetup = account.signedInEmail !== null;
  const longEnough = password.length >= 8;
  const emailOk = EMAIL.test(email.trim());
  const emailProblem = emailTouched && email.trim().length > 0 && !emailOk;
  // One password box: the eye shows what was typed, so there is no second "confirm" box to type it into again.
  const valid = name.trim().length > 0 && agreed && (finishingSetup || (emailOk && longEnough));
  // While the button is grey, one line under it says what is still missing, so nobody is left guessing.
  const missing = valid
    ? null
    : !name.trim()
      ? 'Add your name to continue.'
      : !finishingSetup && !emailOk
        ? 'Add a valid email address.'
        : !finishingSetup && !longEnough
          ? 'Use at least 8 characters for your password.'
          : 'Tick the box to agree to the terms.';
  const note = (text: string) => (
    <Text variant="body-sm" className="text-center text-on-surface-variant">
      {text}
    </Text>
  );

  const create = () => {
    if (!valid || account.busy) return;
    setTakenClosed(false);
    account.submit({ name, email, password });
  };

  const terms = <TermsCheckbox agreed={agreed} onToggle={() => setAgreed((v) => !v)} onTerms={() => router.push('/terms')} onPrivacy={() => router.push('/privacy')} />;

  if (account.step === 'code') {
    return (
      <SetupFrame step="account" pose={images.mail} eyebrow={t('auth.verify.eyebrow')} title={[t('auth.verify.t1'), t('auth.verify.t2')]} body={t('auth.verify.body')} hero={<MailHero filled={digits} busy={account.busy} />}>
        <CodeStep
          email={account.codeEmail}
          busy={account.busy}
          error={account.error}
          submitLabel="Unlock my card"
          submitIcon="key"
          onSubmit={account.verify}
          onResend={account.resend}
          onBack={account.backToForm}
          onProgress={setDigits}
          reason="It proves the email is yours before your XP is saved to it."
        />
      </SetupFrame>
    );
  }

  if (finishingSetup) {
    const via = account.signedInVia;
    const provider = via === 'apple' ? 'Apple' : 'Google';
    return (
      <AuthScreen journey quest="almost">
        <ConfettiRain count={24} bursts={3} />
        <AuthHero layout="side" pose="celebrate" title="You’re Signed In!" subtitle="One last thing, then your first lesson." size={100} />

        <View
          className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest p-3"
          style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'], boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest" style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'] }}>
            {via === 'google' ? <GoogleMark size={20} /> : via === 'apple' ? <AppleMark size={20} color={colors['on-surface']} /> : <Icon name="mail" size={20} color={colors.primary} />}
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="label-sm" className="text-on-surface-variant" style={{ letterSpacing: 0.8 }}>
              {via === 'google' ? 'SIGNED IN WITH GOOGLE' : via === 'apple' ? 'SIGNED IN WITH APPLE' : 'SIGNED IN AS'}
            </Text>
            <Text variant="body-md" weight="800" numberOfLines={1}>
              {account.signedInEmail}
            </Text>
          </View>
          <DoneBadge />
        </View>

        <PlayerCard name={name} exam={exam} avatar={avatar} xp={setupXp} />

        <View className="mt-4 gap-1.5">
          <AuthField label="What should Ollie call you?" hideLabel icon="badge" placeholder="What should Ollie call you?" value={name} valid={name.trim().length > 0} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />
          <Text variant="body-sm" className="px-1 text-on-surface-variant">
            {account.signedInName && typedName === null ? `Filled in from your ${provider} account. You can change it.` : 'Ollie will cheer you on by this name.'}
          </Text>
        </View>

        <View className="mt-4">{terms}</View>
        <FriendInviteLink />
        <View className="mt-3">
          <AuthProblem error={account.error} onRetry={create} />
        </View>

        <View className="mt-auto gap-3 pt-6">
          <TactileButton
            label={account.busy ? 'Saving…' : setupXp > 0 ? `Claim +${setupXp} XP and start` : 'Finish setup'}
            tone={setupXp > 0 ? 'reward' : 'primary'}
           
            labelWeight="900"
            leadingIcon={account.busy || setupXp === 0 ? undefined : 'bolt'}
            trailingIcon={account.busy || setupXp > 0 ? undefined : 'arrow_forward'}
            disabled={!valid || account.busy}
            onPress={create}
          />
          {missing ? note(missing) : via ? note(`No new password to remember: next time, just tap ${provider}.`) : null}
          <Pressable accessibilityRole="button" onPress={() => void signOutStudent({ wipe: false }).catch(() => undefined)} hitSlop={8} className="items-center py-1">
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              Not you? Use another account
            </Text>
          </Pressable>
        </View>
      </AuthScreen>
    );
  }

  return (
    <SetupFrame
      step="account"
      pose={images.wave}
      eyebrow={t('setup.signup.eyebrow')}
      title={[t('setup.signup.t1'), t('setup.signup.t2')]}
      body={accountsEnabled ? t('setup.signup.bodyAccounts') : t('setup.signup.body')}
      active="name"
      card={{ name, caret: name.trim().length > 0 && !account.busy }}
    >
      <View className="gap-3">
        <AuthField
          label="What should Ollie call you?"
          hideLabel
          icon="badge"
          placeholder="What should Ollie call you?"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          valid={name.trim().length > 0}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailInput.current?.focus()}
        />
        <SocialButtons social={social} disabled={account.busy} />
        <AuthField
          inputRef={emailInput}
          label="Email address"
          hideLabel
          icon="mail"
          placeholder="Email address"
          value={email}
          valid={emailOk}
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
        <View className="gap-2">
          <PasswordField
            inputRef={passwordInput}
            label="Password"
            hideLabel
            placeholder="Create a password (8+ characters)"
            value={password}
            onChangeText={setPassword}
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="done"
          />
          <PasswordStrength password={password} />
        </View>
        <View className="mt-1">{terms}</View>
        {accountsEnabled ? <FriendInviteLink /> : null}

        <AuthProblem error={account.error} onRetry={create} />

        <View className="pt-1">
          <TactileButton
            label={account.busy ? 'Saving your card…' : setupXp > 0 ? `Claim +${setupXp} XP and save my card` : 'Save my card'}
            tone={setupXp > 0 ? 'reward' : 'primary'}
            labelWeight="900"
            leadingIcon={account.busy || setupXp === 0 ? undefined : 'bolt'}
            trailingIcon={account.busy || setupXp > 0 ? undefined : 'arrow_forward'}
            disabled={!valid || account.busy}
            onPress={create}
          />
        </View>
        {missing ? note(missing) : accountsEnabled ? note('Next: a 6-digit code to your email, so we know it’s yours.') : null}
      </View>

      <View className="flex-row items-center justify-center pt-2">
        <Text variant="body-md" className="text-on-surface-variant">
          Already have an account?
        </Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Log in to your account" onPress={() => router.push('/(auth)/log-in')} hitSlop={8}>
          <Text variant="body-md" weight="900" className="ml-1.5 text-primary">
            Log in
          </Text>
        </Pressable>
      </View>

      <EmailTakenSheet
        email={email.trim().toLowerCase()}
        visible={account.error === EMAIL_TAKEN_ERROR && !takenClosed}
        onLogIn={() => {
          setTakenClosed(true);
          router.push('/(auth)/log-in');
        }}
        onOther={() => {
          setTakenClosed(true);
          setEmail('');
          emailInput.current?.focus();
        }}
      />
    </SetupFrame>
  );
}

/** The age and terms checkbox: a blue tactile tick box, with the two documents as links. */
function TermsCheckbox({ agreed, onToggle, onTerms, onPrivacy }: { agreed: boolean; onToggle: () => void; onTerms: () => void; onPrivacy: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={onToggle} className="flex-row items-start gap-3 px-0.5">
      <View
        className={`mt-0.5 h-6 w-6 items-center justify-center rounded-lg ${agreed ? 'bg-primary-container' : 'bg-surface-container-lowest'}`}
        style={agreed ? { boxShadow: '0 2px 0 0 #2741D9' } : { borderWidth: 2, borderColor: colors['outline-variant'] }}
      >
        {agreed ? <Icon name="check" size={17} color={colors['on-primary']} /> : null}
      </View>
      <Text variant="body-sm" className="flex-1 text-on-surface-variant" style={{ lineHeight: 20 }}>
        I am {LEGAL.minAge} or older and I agree to the{' '}
        <Text variant="body-sm" weight="800" accessibilityRole="link" onPress={onTerms} className="text-primary" style={{ textDecorationLine: 'underline' }}>
          Terms of Service
        </Text>{' '}
        and{' '}
        <Text variant="body-sm" weight="800" accessibilityRole="link" onPress={onPrivacy} className="text-primary" style={{ textDecorationLine: 'underline' }}>
          Privacy Policy
        </Text>
      </Text>
    </Pressable>
  );
}
