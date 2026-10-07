import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { AuthField } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, OrDivider } from '@/components/auth/AuthScreen';
import { CodeStep } from '@/components/auth/CodeStep';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { PasswordField } from '@/components/auth/PasswordField';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { accountsEnabled } from '@/auth/config';
import { useSignUpController } from '@/auth/useSignUpController';
import { LEGAL } from '@/legal/documents';
import { useAcademicStore } from '@/store/academic';
import { useDraftPath, useSetupXp } from '@/store/onboarding';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SocialButton({ label, mark, dark, onPress }: { label: string; mark: React.ReactNode; dark?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`h-[52px] flex-row items-center justify-center gap-3 rounded-xl ${dark ? 'bg-inverse-surface' : 'bg-surface-container-lowest'}`}
          style={{ transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${dark ? '#191930' : colors['surface-container-high']}` }}
        >
          {mark}
          <Text variant="label-lg" className={dark ? 'text-inverse-on-surface' : 'text-on-surface'}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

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
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agreed, setAgreed] = useState(false);

  // An account needs an academic path. Someone who lands here without one (and has none saved on this device) starts onboarding.
  if (!draftPath && !hasProfile) return <Redirect href="/(auth)/journey" />;

  const finishingSetup = account.signedInEmail !== null;
  const longEnough = password.length >= 8;
  const mismatch = confirm.length > 0 && password !== confirm;
  const valid = name.trim().length > 0 && agreed && (finishingSetup || (EMAIL.test(email.trim()) && longEnough && password === confirm));

  const create = () => {
    if (valid && !account.busy) account.submit({ name, email, password });
  };

  const social = (provider: string) => Alert.alert(`${provider} sign-in`, `${provider} sign-in arrives with the account service. For now, create your account with email.`);

  if (account.step === 'code') {
    return (
      <AuthScreen label="Create Account">
        <AuthHero title="Check your email" subtitle="One last step to confirm it is you" />
        <CodeStep email={account.codeEmail} busy={account.busy} error={account.error} submitLabel="Confirm and continue" onSubmit={account.verify} onResend={account.resend} onBack={account.backToForm} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen label="Create Account">
      <AuthHero title={finishingSetup ? 'Almost there' : 'Create your account'} subtitle={finishingSetup ? `Signed in as ${account.signedInEmail}` : 'Start your journey to better grades'} />

      {setupXp > 0 ? (
        <View className="-mt-2 mb-4 flex-row items-center gap-1.5 self-center rounded-full bg-secondary-fixed px-3 py-1">
          <Icon name="bolt" size={14} color={colors.secondary} />
          <Text variant="label-sm" className="text-on-secondary-fixed" style={{ letterSpacing: 0 }}>
            +{setupXp} XP waiting for you
          </Text>
        </View>
      ) : null}

      <View className="gap-4">
        <AuthField label="Full name" icon="person" placeholder="Enter your full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />
        {finishingSetup ? null : (
          <>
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
            />
            <View className="gap-0.5">
              <PasswordField label="Password" placeholder="Create a password" value={password} onChangeText={setPassword} textContentType="newPassword" />
              <View className="mt-1 flex-row items-center gap-1.5 px-1">
                <Icon name="check_circle" size={15} color={longEnough ? colors.primary : colors.outline} />
                <Text variant="body-sm" weight={longEnough ? '800' : '500'} className={longEnough ? 'text-primary' : 'text-outline'}>
                  Use at least 8 characters
                </Text>
              </View>
            </View>
            <View className="gap-0.5">
              <PasswordField label="Confirm password" icon="lock_reset" placeholder="Confirm your password" value={confirm} onChangeText={setConfirm} textContentType="newPassword" />
              {mismatch ? (
                <Text variant="body-sm" className="px-1 pt-1 text-error">
                  Passwords do not match
                </Text>
              ) : null}
            </View>
          </>
        )}

        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} className="mt-1 flex-row items-start gap-3">
          <View className={`mt-0.5 h-5 w-5 items-center justify-center rounded-lg ${agreed ? 'bg-primary' : 'bg-surface-container'}`}>
            {agreed ? <Icon name="check" size={16} color={colors['on-primary']} /> : null}
          </View>
          <Text variant="body-sm" className="flex-1 text-on-surface-variant" style={{ lineHeight: 17 }}>
            I am {LEGAL.minAge} or older and I agree to the{' '}
            <Text variant="body-sm" weight="800" accessibilityRole="link" onPress={() => router.push('/terms')} className="text-primary" style={{ textDecorationLine: 'underline' }}>
              Terms of Service
            </Text>{' '}
            and{' '}
            <Text variant="body-sm" weight="800" accessibilityRole="link" onPress={() => router.push('/privacy')} className="text-primary" style={{ textDecorationLine: 'underline' }}>
              Privacy Policy
            </Text>
          </Text>
        </Pressable>

        <ErrorBanner message={account.error} />

        <View className="pt-2">
          <TactileButton label={account.busy ? 'Creating account...' : finishingSetup ? 'Finish setup' : 'Create account'} radius={12} labelWeight="800" disabled={!valid || account.busy} onPress={create} />
        </View>
      </View>

      {accountsEnabled ? null : (
        <>
          <OrDivider />
          <View className="gap-3">
            <SocialButton label="Continue with Google" mark={<GoogleMark />} onPress={() => social('Google')} />
            <SocialButton label="Continue with Apple" mark={<AppleMark />} dark onPress={() => social('Apple')} />
          </View>
        </>
      )}

      {finishingSetup ? null : (
        <View className="mt-8 flex-row items-center justify-center">
          <Text variant="body-md" className="text-on-surface-variant">
            Already have an account?
          </Text>
          <Pressable accessibilityRole="link" onPress={() => router.push('/(auth)/log-in')} hitSlop={8}>
            <Text variant="body-md" weight="800" className="ml-1 text-primary">
              Log in
            </Text>
          </Pressable>
        </View>
      )}
    </AuthScreen>
  );
}
