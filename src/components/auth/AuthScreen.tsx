import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** Shell for Log In / Create Account: back, brand, screen label, and a keyboard-friendly scroll area. */
export function AuthScreen({ label, children }: { label: string; children: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="h-16 flex-row items-center justify-between px-margin" style={{ boxShadow: '0 1px 8px rgba(0,0,0,0.04)' }}>
        <View className="flex-row items-center gap-space-sm">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))}
            className="h-11 w-11 items-center justify-center rounded-xl"
          >
            <Icon name="arrow_back" size={24} color={colors['on-surface-variant']} />
          </Pressable>
          <View className="flex-row items-center gap-2">
            <Image source={images.logo} contentFit="contain" style={{ height: 34, width: 34 }} accessibilityLabel="BoshPlus logo" />
            <Text variant="headline-sm" weight="900" className="tracking-tight text-primary">
              BoshPlus
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-space-sm">
          <Text variant="label-md" weight="800">
            {label}
          </Text>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
            <Icon name="person" size={18} color={colors['on-primary']} />
          </View>
        </View>
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) + 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Reveal className="w-full max-w-md self-center">{children}</Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Mascot avatar with the small yellow sparkle used at the top of both auth screens. */
export function AuthHero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View className="mb-6 mt-4 items-center">
      <PopIn delay={150}>
        <View className="relative mb-3 h-16 w-16 items-center justify-center rounded-2xl bg-surface-container p-2" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityLabel="BoshPlus mascot" />
          <View className="absolute -bottom-1 -right-1 h-6 w-6 items-center justify-center rounded-full bg-secondary-container">
            <Icon name="auto_awesome" size={14} color={colors['on-secondary-container']} />
          </View>
        </View>
      </PopIn>
      <Text variant="headline-lg-mobile" className="text-center">
        {title}
      </Text>
      <Text variant="body-md" className="mt-1 text-center text-on-surface-variant">
        {subtitle}
      </Text>
    </View>
  );
}

export function OrDivider() {
  return (
    <View className="my-6 items-center justify-center">
      <View className="h-px w-full bg-surface-container-high" />
      <View className="absolute rounded-full bg-surface px-3">
        <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
          or
        </Text>
      </View>
    </View>
  );
}
