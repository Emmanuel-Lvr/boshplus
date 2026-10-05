import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { AuthField } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, OrDivider } from '@/components/auth/AuthScreen';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { draftToProfile, SETUP_STEP_XP } from '@/data/onboarding';
import { useAcademicStore } from '@/store/academic';
import { getOnboardingDraft, useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useUserStore } from '@/store/user';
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

/** Account creation is the last step of onboarding: it saves the profile, pays out the setup XP and signs in. */
export default function SignUpScreen() {
  const router = useRouter();
  const setupXp = useSetupXp();
  const draftPath = useDraftPath();
  const hasProfile = useAcademicStore((s) => s.profile !== null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);

  // An account needs an academic path. Someone who lands here without one (and has none saved on this device) starts onboarding.
  if (!draftPath && !hasProfile) return <Redirect href="/(auth)/journey" />;

  const longEnough = password.length >= 8;
  const mismatch = confirm.length > 0 && password !== confirm;
  const valid = name.trim().length > 0 && EMAIL.test(email.trim()) && longEnough && password === confirm && agreed;

  const create = () => {
    if (!valid) return;
    const user = useUserStore.getState();
    user.setName(name.trim().split(/\s+/)[0]);
    user.setEmail(email.trim().toLowerCase());
    const onboarding = useOnboardingStore.getState();
    if (!onboarding.granted) {
      user.grantXp(onboarding.earnedSteps.length * SETUP_STEP_XP);
      onboarding.markGranted();
    }
    // The wizard's answers become the one academic profile; from here on the app reads only the profile.
    const profile = draftToProfile(getOnboardingDraft());
    if (profile) {
      useAcademicStore.getState().commit(profile);
      onboarding.clearAnswers();
    }
    useSessionStore.getState().signIn();
    router.replace('/(tabs)');
  };

  const social = (provider: string) => Alert.alert(`${provider} sign-in`, `${provider} sign-in arrives with the account service. For now, create your account with email.`);

  const eye = (visible: boolean, toggle: () => void, label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={toggle} hitSlop={8} className="h-9 w-9 items-center justify-center">
      <Icon name={visible ? 'visibility_off' : 'visibility'} size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );

  return (
    <AuthScreen label="Create Account">
      <AuthHero title="Create your account" subtitle="Start your journey to better grades" />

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
          <AuthField
            label="Password"
            icon="lock"
            placeholder="Create a password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            textContentType="newPassword"
            right={eye(showPassword, () => setShowPassword((v) => !v), 'Toggle password visibility')}
          />
          <View className="mt-1 flex-row items-center gap-1.5 px-1">
            <Icon name="check_circle" size={15} color={longEnough ? colors.primary : colors.outline} />
            <Text variant="body-sm" weight={longEnough ? '800' : '500'} className={longEnough ? 'text-primary' : 'text-outline'}>
              Use at least 8 characters
            </Text>
          </View>
        </View>
        <View className="gap-0.5">
          <AuthField
            label="Confirm password"
            icon="lock_reset"
            placeholder="Confirm your password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            textContentType="newPassword"
            right={eye(showConfirm, () => setShowConfirm((v) => !v), 'Toggle confirm password visibility')}
          />
          {mismatch ? (
            <Text variant="body-sm" className="px-1 pt-1 text-error">
              Passwords do not match
            </Text>
          ) : null}
        </View>

        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} className="mt-1 flex-row items-start gap-3">
          <View className={`mt-0.5 h-5 w-5 items-center justify-center rounded-lg ${agreed ? 'bg-primary' : 'bg-surface-container'}`}>
            {agreed ? <Icon name="check" size={16} color={colors['on-primary']} /> : null}
          </View>
          <Text variant="body-sm" className="flex-1 text-on-surface-variant" style={{ lineHeight: 17 }}>
            I agree to the{' '}
            <Text variant="body-sm" weight="800" className="text-primary" style={{ textDecorationLine: 'underline' }}>
              Terms of Service
            </Text>{' '}
            and{' '}
            <Text variant="body-sm" weight="800" className="text-primary" style={{ textDecorationLine: 'underline' }}>
              Privacy Policy
            </Text>
          </Text>
        </Pressable>

        <View className="pt-2">
          <TactileButton label="Create account" radius={12} labelWeight="800" disabled={!valid} onPress={create} />
        </View>
      </View>

      <OrDivider />

      <View className="gap-3">
        <SocialButton label="Continue with Google" mark={<GoogleMark />} onPress={() => social('Google')} />
        <SocialButton label="Continue with Apple" mark={<AppleMark />} dark onPress={() => social('Apple')} />
      </View>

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
    </AuthScreen>
  );
}
