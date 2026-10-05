import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { forPath, paywallFeatures } from '@/data/premium';
import { useAcademicPath } from '@/store/academic';
import { colors, shadowSm } from '@/theme';

/** Soft paywall: a dimmed backdrop with a bottom sheet. Presented as a transparent modal. */
export default function PaywallScreen() {
  const pathLabel = pathInfo(useAcademicPath()).short;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.4)' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => router.back()} style={{ flex: 1 }} />
      <View
        className="w-full max-w-lg self-center overflow-hidden bg-surface-container-lowest"
        style={{ maxHeight: '92%', borderTopLeftRadius: 32, borderTopRightRadius: 32, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', paddingBottom: insets.bottom }}
      >
        <View className="w-full items-center pb-1 pt-3">
          <View className="h-1.5 w-12 rounded-full" style={{ backgroundColor: 'rgba(197,197,217,0.6)' }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          <View className="flex-row items-center justify-between px-space-md pt-space-xs">
            <View className="flex-row items-center gap-1 rounded-full bg-secondary-container px-2.5 py-1">
              <Icon name="local_fire_department" size={14} color={colors['on-secondary-container']} />
              <Text variant="label-sm" className="uppercase tracking-wider text-on-secondary-container">
                {' Exam Season Special'}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          </View>

          <View className="items-center px-space-md pb-space-sm pt-2">
            <View className="mb-3">
              <Glow color="rgba(222,224,255,0.7)" size={96} style={{ position: 'absolute', transform: [{ scale: 1.15 }] }} />
              <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-surface-container-low p-2" style={{ boxShadow: shadowSm }}>
                <Image source={images.premium} contentFit="contain" style={{ width: '100%', height: '100%' }} />
              </View>
              <View className="absolute -bottom-1 -right-1 h-8 w-8 items-center justify-center rounded-full bg-secondary-container" style={{ boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
                <Icon name="key" size={18} color={colors['on-secondary-container']} />
              </View>
            </View>
            <Text variant="headline-lg-mobile" className="mb-1 text-center tracking-tight">
              You&apos;ve unlocked a Premium feature!
            </Text>
            <Text variant="body-md" className="max-w-sm text-center text-on-surface-variant">
              Full 3-Hour {pathLabel} Mock Exams with regional leaderboard rankings are part of{' '}
              <Text variant="body-md" weight="700" className="text-primary">
                BoshPlus Premium
              </Text>
              .
            </Text>
          </View>

          <View className="mb-space-md gap-2.5 px-space-md">
            {paywallFeatures.map((f) => (
              <View key={f.title} className="flex-row items-start gap-3 rounded-2xl bg-surface-container-low p-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: f.bg }}>
                  <Icon name={f.icon} size={22} color={f.fg} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg" style={{ lineHeight: 20 }}>
                    {forPath(f.title, pathLabel)}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {f.text}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <View className="mb-space-md px-space-md">
            <LinearGradient
              colors={[colors['secondary-fixed'], colors['secondary-container'], colors['secondary-fixed-dim']]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{ padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', boxShadow: shadowSm }}
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(37,26,0,0.1)' }}>
                  <Icon name="bolt" size={20} color={colors['on-secondary-fixed']} />
                </View>
                <View className="min-w-0 flex-1">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-secondary-fixed">
                      Flash Exam Deal
                    </Text>
                    <View className="rounded bg-on-secondary-fixed px-1.5 py-0.5">
                      <Text variant="label-sm" weight="900" className="text-secondary-fixed">
                        66% OFF
                      </Text>
                    </View>
                  </View>
                  <Text variant="body-sm" weight="600" className="text-on-secondary-fixed" style={{ opacity: 0.9 }}>
                    3 Months for only{' '}
                    <Text variant="body-sm" weight="800" className="text-on-secondary-fixed">
                      6,000 XAF
                    </Text>{' '}
                    <Text variant="body-sm" className="text-on-secondary-fixed" style={{ opacity: 0.75 }}>
                      (2,000 XAF/mo)
                    </Text>
                  </Text>
                </View>
              </View>
              <View className="ml-2 rounded-lg px-2 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.8)' }}>
                <Text variant="label-sm" weight="900" className="tracking-tight" style={{ fontSize: 10, letterSpacing: -0.2 }}>
                  MTN / ORANGE
                </Text>
              </View>
            </LinearGradient>
          </View>

        </ScrollView>

        <View className="gap-2.5 px-space-md pb-space-sm pt-space-xs" style={{ boxShadow: '0 -8px 16px -8px rgba(0,0,0,0.06)' }}>
          <TactileButton
            label="Unlock All Mocks & AI Tutor"
            tone="pill"
            radius={16}
            edgeColor={colors['on-primary-fixed-variant']}
            trailingIcon="arrow_forward"
            onPress={() => router.replace('/premium')}
          />
          <Pressable accessibilityRole="button" onPress={() => router.back()} className="h-11 items-center justify-center rounded-2xl">
            <Text variant="label-md" className="text-on-surface-variant">
              Maybe Later (Continue with 10 free daily queries)
            </Text>
          </Pressable>
          <View className="flex-row items-center justify-center gap-1.5 pt-1">
            <Icon name="verified_user" size={14} color={colors.outline} />
            <Text variant="label-sm" weight="500" className="text-center text-outline" style={{ flexShrink: 1 }}>
              Cancel anytime with 1 tap • No card needed, supports Mobile Money
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
