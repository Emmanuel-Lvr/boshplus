import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { AuthField } from '@/components/auth/AuthField';
import { AuthHero, AuthScreen, OrDivider } from '@/components/auth/AuthScreen';
import { AppleMark, GoogleMark } from '@/components/auth/SocialMarks';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useStreak, useUserStore } from '@/store/user';
import { colors } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Phase = 'idle' | 'working' | 'done';

export default function LogInScreen() {
  const router = useRouter();
  const streak = useStreak();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ready = EMAIL.test(email.trim()) && password.length > 0;

  const submit = () => {
    if (!ready || phase !== 'idle') return;
    setError(null);
    // Placeholder auth until the account service exists: only the account saved on this device can sign in,
    // and the password is not checked.
    const saved = useUserStore.getState().email;
    if (!saved || saved !== email.trim().toLowerCase()) {
      setError("We couldn't find an account for that email on this device. Check the address or create a new account.");
      return;
    }
    setPhase('working');
    timers.current.push(
      setTimeout(() => {
        setPhase('done');
        timers.current.push(
          setTimeout(() => {
            useSessionStore.getState().signIn();
            router.replace('/(tabs)');
          }, 500),
        );
      }, 700),
    );
  };

  const social = (provider: string) => Alert.alert(`${provider} sign-in`, `${provider} sign-in arrives with the account service. For now, log in with your email.`);
  // Placeholder until real Apple sign-in exists: no Apple credential is checked. Someone who has already set up
  // BoshPlus on this device keeps their exam path; a fresh device gets GCE Advanced Level (the path with the most
  // content) so they can reach Home straight away and change it in Profile -> Academic Profile.
  const apple = () => {
    const academic = useAcademicStore.getState();
    if (!academic.profile) academic.commit({ path: 'GCE_AL', subjects: [] });
    useSessionStore.getState().signIn();
    router.replace('/(tabs)');
  };
  const createAccount = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'));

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
          onChangeText={(t) => {
            setEmail(t);
            setError(null);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
        />
        <View className="gap-1">
          <AuthField
            label="Password"
            icon="lock"
            radius={16}
            height={54}
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!show}
            autoCapitalize="none"
            textContentType="password"
            onSubmitEditing={submit}
            right={
              <Pressable accessibilityRole="button" accessibilityLabel="Toggle password visibility" onPress={() => setShow((v) => !v)} hitSlop={8} className="h-10 w-10 items-center justify-center">
                <Icon name={show ? 'visibility_off' : 'visibility'} size={20} color={colors['on-surface-variant']} />
              </Pressable>
            }
          />
          <View className="items-end pt-1">
            <Pressable accessibilityRole="link" onPress={() => Alert.alert('Reset password', 'Password reset arrives with the account service.')} hitSlop={8}>
              <Text variant="label-md" className="text-primary">
                Forgot password?
              </Text>
            </Pressable>
          </View>
        </View>

        {error ? (
          <View className="flex-row items-start gap-2 rounded-xl bg-error-container p-3">
            <Icon name="error" size={18} color={colors.error} />
            <Text variant="body-sm" className="flex-1 text-on-error-container">
              {error}
            </Text>
          </View>
        ) : null}

        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !ready, busy: phase === 'working' }} disabled={!ready || phase !== 'idle'} onPress={submit} className="pt-2">
          {({ pressed }) => (
            <View
              className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl"
              style={{
                backgroundColor: !ready ? colors['surface-container-high'] : phase === 'done' ? colors['secondary-container'] : colors.primary,
                transform: [{ translateY: pressed ? 4 : 0 }],
                boxShadow: pressed || !ready ? '0 0 0 0 transparent' : `0 4px 0 0 ${phase === 'done' ? colors['secondary-fixed-dim'] : '#2741D9'}`,
              }}
            >
              <Text variant="label-lg" className={!ready ? 'text-outline' : phase === 'done' ? 'text-on-secondary-container' : 'text-on-primary'}>
                {phase === 'working' ? 'Logging in...' : phase === 'done' ? 'Welcome back!' : 'Log in'}
              </Text>
              {phase === 'working' ? (
                <ActivityIndicator color={colors['on-primary']} />
              ) : (
                <Icon name={phase === 'done' ? 'check' : 'arrow_forward'} size={20} color={!ready ? colors.outline : phase === 'done' ? colors['on-secondary-container'] : colors['on-primary']} />
              )}
            </View>
          )}
        </Pressable>
      </View>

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
