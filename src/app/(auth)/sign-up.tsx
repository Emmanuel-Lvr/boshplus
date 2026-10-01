import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { brand } from '@/theme';

const INPUT_RADIUS = 12;

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z" fill="#4285F4" />
      <Path d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.24v3.15C3.26 21.36 7.34 24 12 24z" fill="#34A853" />
      <Path d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.24C.45 8.16 0 9.94 0 12s.45 3.84 1.24 5.42l4.04-3.15z" fill="#FBBC05" />
      <Path d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.24 6.58l4.04 3.15c.95-2.83 3.6-4.98 6.72-4.98z" fill="#EA4335" />
    </Svg>
  );
}

function Field({
  label,
  icon,
  right,
  accessory,
  ...input
}: { label: string; icon?: string; right?: React.ReactNode; accessory?: React.ReactNode } & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-brand-ink2" style={{ fontSize: 12 }}>
          {label}
        </Text>
        {accessory}
      </View>
      <View className="justify-center">
        <TextInput
          {...input}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor="rgba(143,146,161,0.6)"
          className="h-12 px-3.5 text-brand-ink"
          style={{
            fontFamily: 'NunitoSans_600SemiBold',
            fontSize: 15,
            backgroundColor: focused ? '#ffffff' : brand.bgLight,
            borderWidth: focused ? 2 : 1,
            borderColor: focused ? brand.primary : brand.border,
            borderRadius: INPUT_RADIUS,
            paddingRight: 44,
          }}
        />
        <View className="absolute right-3.5">{right ?? (icon ? <Icon name={icon} size={20} color={brand.inkLight} /> : null)}</View>
      </View>
    </View>
  );
}

export default function SignUpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const strong = password.length >= 8 && /\d/.test(password) && /[A-Za-z]/.test(password);
  const next = () => router.replace('/(auth)/subjects');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-white" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-between bg-white px-5 pb-2 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back to previous screen"
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-full"
          style={{ backgroundColor: brand.bgLight, borderWidth: 1, borderColor: brand.border }}
        >
          <Icon name="chevron_left" size={24} color={brand.ink} />
        </Pressable>
        <View className="flex-row items-center gap-2 rounded-full py-1 pl-1 pr-3" style={{ backgroundColor: '#F5F7FF', borderWidth: 1, borderColor: '#DDE4FF' }}>
          <Image source={images.mascotAvatar} contentFit="cover" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff' }} />
          <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-brand-primary" style={{ fontSize: 12 }}>
            BoshPlus
          </Text>
        </View>
        <View className="rounded-full bg-amber-50 px-2.5 py-1" style={{ borderWidth: 1, borderColor: '#fde68a' }}>
          <Text variant="label-sm" weight="800" className="text-amber-700" style={{ fontSize: 11, letterSpacing: 0.3 }}>
            GCE • HND
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View className="gap-1 pt-1">
          <Text variant="headline-lg-mobile" weight="900" className="tracking-tight text-brand-ink" style={{ fontSize: 26, lineHeight: 32 }}>
            Create your account
          </Text>
          <Text variant="body-md" weight="500" className="text-brand-ink2" style={{ fontSize: 14, lineHeight: 20 }}>
            Join over 25,000 students preparing for GCE & HND exams in West & Central Africa.
          </Text>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Sign up with Google" onPress={next} className="pt-1">
          {({ pressed }) => (
            <View
              className="h-[50px] flex-row items-center justify-center gap-3 bg-white"
              style={{
                borderWidth: 1,
                borderColor: brand.border,
                borderRadius: INPUT_RADIUS,
                transform: [{ translateY: pressed ? 2 : 0 }],
                boxShadow: pressed ? '0 1px 0 #D7DAE5' : '0 3px 0 #D7DAE5',
              }}
            >
              <GoogleMark />
              <Text variant="body-md" weight="700" className="text-brand-ink" style={{ fontSize: 15 }}>
                Continue with Google
              </Text>
            </View>
          )}
        </Pressable>

        <View className="items-center justify-center py-1">
          <View className="w-full" style={{ height: 1, backgroundColor: brand.border }} />
          <View className="absolute bg-white px-3">
            <Text variant="label-sm" weight="700" className="uppercase tracking-wide text-brand-inkLight" style={{ fontSize: 12 }}>
              or sign up with email
            </Text>
          </View>
        </View>

        <View className="gap-3.5">
          <Field label="Full Name" icon="person" value={name} onChangeText={setName} placeholder="e.g. Emmanuel Tabi" autoCapitalize="words" autoComplete="name" textContentType="name" />
          <Field
            label="Email Address"
            icon="mail"
            value={email}
            onChangeText={setEmail}
            placeholder="e.g. emmanuel@student.cm"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            textContentType="newPassword"
            accessory={
              strong ? (
                <View className="rounded-full bg-emerald-50 px-2 py-0.5" style={{ borderWidth: 1, borderColor: '#a7f3d0' }}>
                  <Text variant="label-sm" weight="700" className="text-brand-correct" style={{ fontSize: 11, letterSpacing: 0 }}>
                    Strong password ✓
                  </Text>
                </View>
              ) : null
            }
            right={
              <Pressable accessibilityRole="button" accessibilityLabel="Toggle password visibility" onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={20} color={brand.inkLight} />
              </Pressable>
            }
          />

          <View className="gap-1">
            <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-brand-ink2" style={{ fontSize: 12 }}>
              Target Exam Curriculum
            </Text>
            <Pressable
              accessibilityRole="button"
              className="h-12 flex-row items-center justify-between px-3.5"
              style={{ backgroundColor: brand.bgLight, borderWidth: 1, borderColor: brand.border, borderRadius: INPUT_RADIUS }}
            >
              <View className="flex-row items-center gap-2">
                <Pulse>
                  <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: brand.primary }} />
                </Pulse>
                <Text variant="body-md" weight="700" className="text-brand-ink" style={{ fontSize: 14 }}>
                  GCE Advanced Level (A-Level)
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="rounded bg-blue-100 px-1.5 py-0.5">
                  <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-brand-primary" style={{ fontSize: 10 }}>
                    2025
                  </Text>
                </View>
                <Icon name="expand_more" size={16} color={brand.inkLight} />
              </View>
            </Pressable>
          </View>
        </View>

        <View className="flex-row items-start gap-2 px-1 pt-1">
          <View className="mt-0.5">
            <Icon name="verified_user" size={16} color="#059669" />
          </View>
          <Text variant="body-sm" weight="500" className="flex-1 text-brand-ink2" style={{ fontSize: 12, lineHeight: 15 }}>
            By continuing, you agree to BoshPlus&apos;s{' '}
            <Text variant="body-sm" weight="600" className="text-brand-ink" style={{ fontSize: 12, textDecorationLine: 'underline' }}>
              Terms
            </Text>
            .{' '}
            <Text variant="body-sm" weight="600" style={{ fontSize: 12, color: '#047857' }}>
              Works 100% offline
            </Text>{' '}
            on low-bandwidth networks.
          </Text>
        </View>
      </ScrollView>

      <View className="gap-3 bg-white p-5 pt-3" style={{ borderTopWidth: 1, borderTopColor: 'rgba(230,232,240,0.6)', paddingBottom: Math.max(insets.bottom, 20) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Create Free Account" onPress={next}>
          {({ pressed }) => (
            <View
              className="h-[52px] flex-row items-center justify-center gap-2"
              style={{
                backgroundColor: brand.primary,
                borderRadius: INPUT_RADIUS,
                transform: [{ translateY: pressed ? 3 : 0 }],
                boxShadow: pressed ? `0 1px 0 ${brand.primaryDark}` : `0 4px 0 ${brand.primaryDark}`,
              }}
            >
              <Text variant="label-lg" weight="800" className="tracking-wide text-white" style={{ fontSize: 16 }}>
                Create Free Account
              </Text>
              <Icon name="arrow_forward" size={20} color="#ffffff" />
            </View>
          )}
        </Pressable>
        <View className="items-center">
          <Text variant="body-sm" weight="500" className="text-brand-ink2" style={{ fontSize: 13 }}>
            Already have an account?{' '}
            <Text variant="body-sm" weight="800" className="text-brand-primary" style={{ fontSize: 13 }}>
              Log in
            </Text>
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
