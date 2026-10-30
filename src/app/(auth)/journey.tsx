import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Float, Pulse } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { JOURNEY_ROUTE, resumeRoutes } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { colors } from '@/theme';

function FloatChip({ icon, tint, fg, size = 20, pad = 8, style, delay = 0, tilt = 2 }: { icon: string; tint: string; fg: string; size?: number; pad?: number; style: object; delay?: number; tilt?: number }) {
  return (
    <Float style={{ position: 'absolute', ...style }} duration={3400} delay={delay} tilt={tilt} amplitude={5}>
      <View className="items-center justify-center rounded-full" style={{ backgroundColor: tint, padding: pad, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <Icon name={icon} size={size} color={fg} />
      </View>
    </Float>
  );
}

const BENEFITS = [
  { icon: 'target', label: 'Smart Goals', bg: colors['primary-fixed'], fg: colors['on-primary-fixed'] },
  { icon: 'school', label: 'Curated Prep', bg: colors['secondary-fixed'], fg: colors['on-secondary-fixed'] },
  { icon: 'insights', label: 'XP Streaks', bg: colors['tertiary-fixed'], fg: colors['on-tertiary-fixed'] },
];

/** Onboarding 01 "Let's build your learning journey": the intro to the personalisation flow. */
export default function JourneyIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // A short screen (or a large font setting, which needs the room) gets a smaller Ollie.
  const { height, fontScale } = useWindowDimensions();
  const compact = height < 760 || (height < 880 && fontScale > 1.15);
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const at = useOnboardingStore((s) => s.at);
  // A student who left part-way through (or whose app restarted) picks up where they were, with their answers.
  const resume = resumeRoutes({ family, level, status }, at);
  const logInNext = useSessionStore((s) => s.logInNext);

  // Arrived here from "Sign in again": go straight on to Log In (back still returns to this intro).
  useEffect(() => {
    if (!logInNext) return;
    useSessionStore.setState({ logInNext: false });
    router.push('/(auth)/log-in');
  }, [logInNext, router]);

  const start = () => {
    // Starting the journey afresh always starts from a clean slate.
    useOnboardingStore.getState().reset();
    router.push(JOURNEY_ROUTE.path as never);
  };
  // Opens each earlier step in turn, so the back arrow still walks back through them.
  const pickUp = () => resume.forEach((route) => router.push(route as never));

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="h-16 flex-row items-center justify-center gap-space-sm">
        <Image source={images.logo} contentFit="contain" style={{ height: 34, width: 34 }} accessibilityLabel="BoshPlus logo" />
        <View>
          <Text variant="headline-sm" className="leading-none tracking-tight text-primary" style={{ lineHeight: 20 }}>
            BoshPlus
          </Text>
          <Text variant="label-sm" weight="700" className="text-on-surface-variant" style={{ letterSpacing: 0.6 }}>
            Learn. Play. Level Up.
          </Text>
        </View>
      </View>

      {/* Scrolls rather than squashing on a short phone or with a large font setting (it ran under the button at 1.3x on a 360x800 Android). */}
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 12 }}>
        <View className="w-full max-w-md items-center self-center px-margin">
        <View className="h-64 w-64 items-center justify-center" style={compact ? { transform: [{ scale: 0.8 }], marginVertical: -26 } : undefined}>
          <Pulse style={{ position: 'absolute', width: 256, height: 256 }}>
            <View className="h-64 w-64 rounded-full bg-surface-container" style={{ opacity: 0.8 }} />
          </Pulse>
          <View className="absolute rounded-full bg-surface-container-low" style={{ width: 232, height: 232, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }} />
          <FloatChip icon="bolt" tint={colors['secondary-container']} fg={colors['on-secondary-fixed']} style={{ top: -4, right: -4 }} tilt={3} />
          <FloatChip icon="star" tint={colors['secondary-fixed']} fg={colors['on-secondary-fixed-variant']} size={18} pad={6} style={{ top: 32, left: -12 }} delay={300} tilt={-3} />
          <FloatChip icon="menu_book" tint={colors['tertiary-fixed']} fg={colors['on-tertiary-fixed']} size={18} style={{ bottom: 20, right: -12 }} delay={600} />
          <FloatChip icon="trophy" tint={colors['secondary-container']} fg={colors['on-secondary-container']} size={18} style={{ bottom: 16, left: -8 }} delay={900} tilt={-2} />
          <Image source={images.wave} contentFit="contain" style={{ width: 182, height: 176 }} accessibilityLabel="Professor Ollie waving hello" />
          <View
            className="absolute left-3 top-[-12px] flex-row items-center gap-1.5 rounded-xl bg-surface-container-lowest px-3.5 py-1.5"
            style={{ transform: [{ rotate: '-3deg' }], boxShadow: '0 4px 12px rgba(25,25,48,0.08)' }}
          >
            <Icon name="waving_hand" size={18} color={colors.secondary} />
            <Text variant="label-md" weight="700">
              Hi, I&apos;m Ollie!
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row items-center gap-1.5 rounded-full bg-surface-container px-3 py-1">
          <Icon name="schedule" size={14} color={colors['on-surface-variant']} />
          <Text variant="label-sm" className="uppercase tracking-wider">
            About 60 seconds
          </Text>
        </View>

        <View className="mt-5 items-center px-space-sm">
          <Text variant="headline-lg-mobile" className="mb-2 text-center tracking-tight">
            Let&apos;s build your learning journey.
          </Text>
          <Text variant="body-md" className="max-w-xs text-center text-on-surface-variant" style={{ lineHeight: 22 }}>
            Tell us a little about yourself and we&apos;ll personalize BoshPlus for your target exams.
          </Text>
        </View>

        <View className="mt-6 w-full flex-row gap-2">
          {BENEFITS.map((b) => (
            <View key={b.label} className="flex-1 items-center rounded-xl bg-surface-container-low p-2.5" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <View className="mb-1 h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: b.bg }}>
                <Icon name={b.icon} size={16} color={b.fg} />
              </View>
              <Text variant="label-sm">{b.label}</Text>
            </View>
          ))}
        </View>
        </View>
      </ScrollView>

      <View className="w-full max-w-md items-center gap-2.5 self-center px-margin" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
        {resume.length > 0 ? (
          <>
            <TactileButton label="PICK UP WHERE YOU LEFT OFF" trailingIcon="arrow_forward" labelWeight="800" radius={12} onPress={pickUp} />
            <Pressable accessibilityRole="button" accessibilityLabel="Start over and clear my answers" onPress={start} className="min-h-[36px] items-center justify-center">
              <Text variant="label-md" weight="800" className="text-primary">
                Start over
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <TactileButton label="LET'S BUILD IT" trailingIcon="arrow_forward" labelWeight="800" radius={12} onPress={start} />
            <Text variant="label-sm" className="max-w-xs text-center text-on-surface-variant" style={{ letterSpacing: 0.2 }}>
              Your answers shape your lessons, challenges, and tailored study plan.
            </Text>
          </>
        )}
        <Pressable accessibilityRole="link" onPress={() => router.push('/(auth)/log-in')} className="min-h-[36px] items-center justify-center">
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Already have an account?{' '}
            <Text variant="label-md" weight="800" className="text-primary">
              Log in
            </Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
