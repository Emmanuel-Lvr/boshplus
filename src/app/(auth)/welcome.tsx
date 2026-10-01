import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Float, Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { onboardingCopy, onboardingSteps } from '@/data/onboarding';
import { brand } from '@/theme';

const FLOAT_CARD = '0 10px 25px -5px rgba(61,90,254,0.12), 0 8px 10px -6px rgba(0,0,0,0.04)';

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <View
      className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
      style={{ backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 1, borderColor: brand.border, boxShadow: FLOAT_CARD }}
    >
      {children}
    </View>
  );
}

function Chip({ bg, border, children }: { bg: string; border: string; children: React.ReactNode }) {
  return (
    <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: bg, borderWidth: 1, borderColor: border }}>
      {children}
    </View>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const next = () => router.push('/(auth)/sign-up');

  return (
    <View className="flex-1 justify-between bg-brand-canvas" style={{ paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }}>
      <View className="flex-row items-center justify-between px-6 pt-3">
        <View accessibilityRole="tablist" className="flex-row items-center gap-1.5">
          {Array.from({ length: onboardingSteps }, (_, i) => (
            <View
              key={i}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === 0 }}
              accessibilityLabel={`Step ${i + 1} of ${onboardingSteps}`}
              className="h-2 rounded-full"
              style={{ width: i === 0 ? 28 : 8, backgroundColor: i === 0 ? brand.primary : brand.border }}
            />
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip onboarding intro" onPress={next} className="min-h-[48px] min-w-[48px] items-end justify-center">
          <Text variant="body-md" weight="700" className="text-brand-ink2" style={{ fontSize: 14 }}>
            Skip
          </Text>
        </Pressable>
      </View>

      <View className="my-auto items-center px-6">
        <View className="h-64 w-64 items-center justify-center">
          <Pulse style={{ position: 'absolute', width: 256, height: 256 }}>
            <View className="h-64 w-64 rounded-full" style={{ backgroundColor: 'rgba(191,219,254,0.5)', boxShadow: '0 0 40px 10px rgba(191,219,254,0.5)' }} />
          </Pulse>
          <LinearGradient
            colors={['#ffffff', 'rgba(239,246,255,0.7)']}
            style={{ position: 'absolute', width: 224, height: 224, borderRadius: 112, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' }}
          />
          <Image source={images.celebrate} contentFit="contain" style={{ width: 208, height: 208 }} accessibilityLabel="BoshPlus owl mascot celebrating" />

          <Float style={{ position: 'absolute', top: -4, left: -8 }} duration={3200}>
            <Badge>
              <View className="h-5 w-5 items-center justify-center rounded-full bg-amber-100">
                <Text style={{ fontSize: 12 }}>⚡</Text>
              </View>
              <Text variant="label-sm" weight="900" className="text-brand-ink" style={{ fontSize: 12, letterSpacing: -0.2 }}>
                +50 XP
              </Text>
            </Badge>
          </Float>
          <Float style={{ position: 'absolute', top: 16, right: -12 }} duration={3800} delay={400} tilt={-3} amplitude={5}>
            <Badge>
              <Text style={{ fontSize: 12 }}>🔥</Text>
              <Text variant="label-sm" weight="800" className="text-brand-streak" style={{ fontSize: 12, letterSpacing: 0 }}>
                12 Streak
              </Text>
            </Badge>
          </Float>
          <Float style={{ position: 'absolute', bottom: 8, right: -4 }} duration={4000} delay={800}>
            <Badge>
              <Text style={{ fontSize: 12 }}>👑</Text>
              <Text variant="label-sm" weight="800" className="text-brand-ai" style={{ fontSize: 12, letterSpacing: 0 }}>
                Level 18
              </Text>
            </Badge>
          </Float>
          <Float style={{ position: 'absolute', bottom: 20, left: 4 }} duration={3800} delay={400} tilt={-3} amplitude={5}>
            <View className="h-8 w-8 items-center justify-center rounded-full bg-white" style={{ borderWidth: 1, borderColor: brand.border, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <Text variant="label-sm" weight="900" style={{ fontSize: 12, color: brand.xp, letterSpacing: 0 }}>
                ★
              </Text>
            </View>
          </Float>
        </View>
      </View>

      <View className="items-center px-6">
        <Text variant="headline-lg-mobile" weight="800" className="mb-2 text-center text-brand-ink" style={{ fontSize: 26, lineHeight: 32 }}>
          {onboardingCopy.title}
        </Text>
        <Text variant="body-md" weight="400" className="mb-4 text-center text-brand-ink2" style={{ maxWidth: 326 }}>
          {onboardingCopy.body}
        </Text>
        <View className="flex-row flex-wrap items-center justify-center gap-1.5" style={{ maxWidth: 340 }}>
          <Chip bg="#eff6ff" border="#dbeafe">
            <Icon name="check" size={12} color={brand.primary} />
            <Text variant="label-sm" weight="700" className="text-brand-primary" style={{ fontSize: 11, letterSpacing: 0 }}>
              GCE Ordinary & Advanced Level
            </Text>
          </Chip>
          <Chip bg="#faf5ff" border="#f3e8ff">
            <Icon name="menu_book" size={12} color={brand.ai} />
            <Text variant="label-sm" weight="700" className="text-brand-ai" style={{ fontSize: 11, letterSpacing: 0 }}>
              HND & University Prep
            </Text>
          </Chip>
          <Chip bg="#ecfdf5" border="#d1fae5">
            <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: brand.correct }} />
            <Text variant="label-sm" weight="700" className="text-brand-correct" style={{ fontSize: 11, letterSpacing: 0 }}>
              Works 100% Offline
            </Text>
          </Chip>
        </View>
      </View>

      <View className="items-center gap-3 p-6 pt-3">
        <Pressable accessibilityRole="button" accessibilityLabel="Continue to next onboarding step" onPress={next} style={{ alignSelf: 'stretch' }}>
          {({ pressed }) => (
            <View
              className="h-12 flex-row items-center justify-center rounded-full"
              style={{
                backgroundColor: brand.primary,
                transform: [{ translateY: pressed ? 4 : 0 }],
                boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 ${brand.primaryDark}`,
              }}
            >
              <Text variant="label-lg" weight="800" className="tracking-wide text-white" style={{ fontSize: 16 }}>
                Continue
              </Text>
              <View className="ml-1.5">
                <Icon name="arrow_forward" size={20} color="#ffffff" />
              </View>
            </View>
          )}
        </Pressable>
        <Pressable accessibilityRole="link" onPress={next} className="min-h-[36px] items-center justify-center">
          <Text variant="label-md" weight="700" className="text-brand-ink2" style={{ fontSize: 12, letterSpacing: 0 }}>
            Already have an account?{' '}
            <Text variant="label-md" weight="700" className="text-brand-primary" style={{ fontSize: 12, letterSpacing: 0 }}>
              Log In
            </Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
