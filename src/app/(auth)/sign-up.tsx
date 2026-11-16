import { Redirect, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type TextInputInstance } from 'react-native';

import { signOutStudent } from '@/auth/signout';
import { useSignUpController } from '@/auth/useSignUpController';
import { useSocialSignIn } from '@/auth/useSocialSignIn';
import { AuthField, DoneBadge } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, HeroChip } from '@/components/auth/AuthScreen';
import { CodeStep } from '@/components/auth/CodeStep';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { PasswordField } from '@/components/auth/PasswordField';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { SocialButtons } from '@/components/auth/SocialButtons';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Image } from 'expo-image';
import { Float } from '@/components/ui/motion';
import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { LEGAL } from '@/legal/documents';
import { useAcademicStore } from '@/store/academic';
import { useDraftPath, useSetupXp } from '@/store/onboarding';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Account creation is the last step of onboarding. With accounts switched on it makes the real account and confirms the
 * email with a code; the profile, setup XP and sign-in are saved only once that has worked (see useSignUpController).
 */
export default function SignUpScreen() {
  const router = useRouter();
  const setupXp = useSetupXp();
  const draftPath = useDraftPath();
  const hasProfile = useAcademicStore((s) => s.profile !== null);
  const account = useSignUpController();
  // A new Google or Apple account lands on "You're signed in" (name and terms) below. An account that already existed is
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
  const [emailTouched, setEmailTouched] = useState(false);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);

  // An account needs an academic path. Someone who lands here without one (and has none saved on this device) starts onboarding.
  if (!draftPath && !hasProfile) return <Redirect href="/(auth)/journey" />;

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
  // The setup quest in the header: name, then email and password, then the terms.
  const questDone = (name.trim() ? 1 : 0) + (emailOk && longEnough ? 1 : 0) + (agreed ? 1 : 0);
  const missingLine = missing ? (
    <Text variant="body-sm" className="text-center text-on-surface-variant">
      {missing}
    </Text>
  ) : null;

  const create = () => {
    if (valid && !account.busy) account.submit({ name, email, password });
  };

  const xpChip = setupXp > 0 ? <HeroChip tone="reward" icon="bolt" iconColor={colors['on-secondary-container']} label={`+${setupXp} XP WHEN YOU FINISH`} /> : null;
  const terms = <TermsCheckbox agreed={agreed} onToggle={() => setAgreed((v) => !v)} onTerms={() => router.push('/terms')} onPrivacy={() => router.push('/privacy')} />;

  if (account.step === 'code') {
    return (
      <AuthScreen journey quest={2}>
        <AuthHero pose="mail" title="Check your email">
          <HeroChip icon="key" iconColor={colors.tertiary} label="SECRET CODE" />
        </AuthHero>
        <CodeStep
          email={account.codeEmail}
          busy={account.busy}
          error={account.error}
          submitLabel="Confirm and continue"
          onSubmit={account.verify}
          onResend={account.resend}
          onBack={account.backToForm}
          reason="We make sure the email is yours before saving your progress to it."
        />
      </AuthScreen>
    );
  }

  if (finishingSetup) {
    const via = account.signedInVia;
    return (
      <AuthScreen journey quest="almost">
        <ConfettiRain count={24} bursts={3} />
        <AuthHero pose="celebrate" title="You're in!" subtitle="One last thing, then your first lesson." />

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

        <View className="mt-4 gap-1.5">
          <AuthField label="What should Ollie call you?" icon="person" placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />
          <Text variant="body-sm" className="px-1 text-on-surface-variant">
            {account.signedInName && typedName === null ? `Filled in from your ${via === 'apple' ? 'Apple' : 'Google'} account. You can change it.` : 'Ollie will cheer you on by this name.'}
          </Text>
        </View>

        <View className="mt-4">{terms}</View>
        <View className="mt-3">
          <ErrorBanner message={account.error} />
        </View>

        <View className="mt-auto gap-3 pt-6">
          {setupXp > 0 ? <RewardCard xp={setupXp} /> : null}
          <TactileButton
            label={account.busy ? 'Saving...' : setupXp > 0 ? 'Claim reward and start' : 'Finish setup'}
            radius={16}
            labelWeight="900"
            trailingIcon={account.busy ? undefined : 'arrow_forward'}
            disabled={!valid || account.busy}
            onPress={create}
          />
          {missingLine}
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
    <AuthScreen journey quest={questDone}>
      <QuestHeader chip={xpChip} />

      <View className="gap-3">
        <AuthField
          label="Full name"
          hideLabel
          icon="person"
          placeholder="Full name"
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
            placeholder="Create a password"
            value={password}
            onChangeText={setPassword}
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="done"
          />
          <PasswordStrength password={password} />
          <Text variant="body-sm" className="px-1 text-on-surface-variant">
            Tap the eye to check what you typed. No need to type it twice.
          </Text>
        </View>
        <View className="mt-1">{terms}</View>

        <ErrorBanner message={account.error} />

        <View className="pt-1">
          <TactileButton
            label={account.busy ? 'Creating account...' : setupXp > 0 ? `Claim +${setupXp} XP and finish` : 'Create account'}
            radius={16}
            labelWeight="900"
            leadingIcon={account.busy || setupXp === 0 ? undefined : 'bolt'}
            trailingIcon={account.busy || setupXp > 0 ? undefined : 'arrow_forward'}
            disabled={!valid || account.busy}
            onPress={create}
          />
        </View>
        {missingLine}
      </View>

      <SocialButtons social={social} disabled={account.busy} />

      <View className="mt-auto flex-row items-center justify-center pt-8">
        <Text variant="body-md" className="text-on-surface-variant">
          Already playing?
        </Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Log in to your account" onPress={() => router.push('/(auth)/log-in')} hitSlop={8}>
          <Text variant="body-md" weight="900" className="ml-1.5 text-primary">
            Log in
          </Text>
        </Pressable>
      </View>
    </AuthScreen>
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

/** The top of Create Account as the last step of the setup quest: a small floating Ollie, the title and the XP chip. */
function QuestHeader({ chip }: { chip: ReactNode }) {
  return (
    <View className="mb-5 mt-2 flex-row items-center gap-3">
      <View className="items-center justify-end" style={{ width: 88, height: 84 }}>
        <View className="absolute rounded-full bg-surface-container" style={{ left: 4, right: 4, top: 6, bottom: 0 }} />
        <Float amplitude={4} tilt={0} duration={3000}>
          <Image source={images.celebrate} contentFit="contain" style={{ width: 80, height: 80 }} accessibilityLabel="Professor Ollie jumping for joy" />
        </Float>
      </View>
      <View className="min-w-0 flex-1 items-start gap-1.5">
        <Text variant="headline-md" weight="900" style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">
          Last step: your account
        </Text>
        {chip}
      </View>
    </View>
  );
}

/** "Your welcome reward": the setup XP as a gold coin, ready to claim with the button under it. */
function RewardCard({ xp }: { xp: number }) {
  return (
    <View className="flex-row items-center gap-3 rounded-2xl px-3.5 py-3" style={{ backgroundColor: 'rgba(255,201,60,0.14)', borderWidth: 1.5, borderColor: 'rgba(221,163,18,0.35)' }}>
      <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: '#FFC93C', boxShadow: '0 4px 0 0 #DDA312' }}>
        <Icon name="bolt" size={22} color="#3d2f00" />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="label-sm" className="text-on-secondary-container" style={{ letterSpacing: 0.8 }}>
          YOUR WELCOME REWARD
        </Text>
        <Text variant="headline-sm" weight="900">
          +{xp} XP
        </Text>
      </View>
      <View className="rounded-full bg-surface-container-lowest px-2 py-0.5" style={{ borderWidth: 1.5, borderColor: 'rgba(221,163,18,0.35)' }}>
        <Text variant="label-sm" className="text-on-secondary-container" style={{ letterSpacing: 0.6 }}>
          READY
        </Text>
      </View>
    </View>
  );
}
