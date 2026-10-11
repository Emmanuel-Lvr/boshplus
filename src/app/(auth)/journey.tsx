import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Float, Pulse } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { JOURNEY_ROUTE } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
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

      <View className="w-full max-w-md flex-1 items-center justify-center self-center px-margin">
        <View className="h-64 w-64 items-center justify-center">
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

      <View className="w-full max-w-md items-center gap-2.5 self-center px-margin" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
        <TactileButton label="LET'S BUILD IT" trailingIcon="arrow_forward" labelWeight="800" radius={12} onPress={() => {
            // Starting the journey always starts from a clean slate.
            useOnboardingStore.getState().reset();
            router.push(JOURNEY_ROUTE.path as never);
          }} />
        <Text variant="label-sm" className="max-w-xs text-center text-on-surface-variant" style={{ letterSpacing: 0.2 }}>
          Your answers shape your lessons, challenges, and tailored study plan.
        </Text>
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
