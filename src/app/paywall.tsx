import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Glow, SlideUp } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { premiumPerks } from '@/data/premium';
import { useT } from '@/i18n';
import { colors, liftOnDark, shadowSm } from '@/theme';

/** Opened when a free student taps something that is part of Premium. A dimmed backdrop with a bottom sheet, as a transparent modal. */
export default function PaywallScreen() {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.4)' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('paywall.dismiss')} onPress={() => router.back()} style={{ flex: 1 }} />
      <SlideUp style={{ width: '100%', maxWidth: 512, alignSelf: 'center', maxHeight: '92%' }}>
      <View
        className="w-full self-center overflow-hidden bg-surface-container-lowest"
        style={{ maxHeight: '92%', borderTopLeftRadius: 32, borderTopRightRadius: 32, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', paddingBottom: insets.bottom }}
      >
        <View className="w-full items-center pb-1 pt-3">
          <View className="h-1.5 w-12 rounded-full" style={{ backgroundColor: 'rgba(197,197,217,0.6)' }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          <View className="flex-row justify-end px-space-md pt-space-xs">
            <Pressable accessibilityRole="button" accessibilityLabel={t('premium.close')} onPress={() => router.back()} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          </View>

          <View className="items-center px-space-md pb-space-sm pt-1">
            <View className="mb-3">
              <Glow color="rgba(222,224,255,0.7)" size={96} style={{ position: 'absolute', transform: [{ scale: 1.15 }] }} />
              <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-surface-container-low p-2" style={{ boxShadow: shadowSm }}>
                <Image source={images.premium} contentFit="contain" style={{ width: '100%', height: '100%' }} />
              </View>
            </View>
            <Text variant="headline-lg-mobile" className="mb-1 text-center tracking-tight">
              {t('paywall.title')}
            </Text>
            <Text variant="body-md" className="max-w-sm text-center text-on-surface-variant">
              {t('paywall.body')}
            </Text>
          </View>

          <View className="mb-space-md gap-2.5 px-space-md">
            {premiumPerks.map((f) => (
              <View key={f.title} className="flex-row items-start gap-3 rounded-2xl bg-surface-container-low p-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: f.bg }}>
                  <Icon name={f.icon} size={22} color={liftOnDark(f.fg)} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg" style={{ lineHeight: 20 }}>
                    {t(f.title)}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t(f.text)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>

        <View className="gap-2.5 px-space-md pb-space-sm pt-space-xs" style={{ boxShadow: '0 -8px 16px -8px rgba(0,0,0,0.06)' }}>
          <TactileButton label={t('paywall.see')} tone="pill" radius={16} edgeColor={colors['on-primary-fixed-variant']} trailingIcon="arrow_forward" onPress={() => router.replace('/premium')} />
          <Pressable accessibilityRole="button" onPress={() => router.back()} className="h-11 items-center justify-center rounded-2xl">
            <Text variant="label-md" className="text-on-surface-variant">
              {t('paywall.later')}
            </Text>
          </Pressable>
        </View>
      </View>
      </SlideUp>
    </View>
  );
}
