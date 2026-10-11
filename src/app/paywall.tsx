import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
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
  const { height } = useWindowDimensions();
  // Opened from a link there may be nothing behind it to go back to: then it closes to the home tab.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(25,25,48,0.4)' }}>
      {/* The dimmed page: a tap anywhere outside the sheet closes it. */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('paywall.dismiss')} onPress={close} style={StyleSheet.absoluteFill} />
      {/* The sheet is docked to the bottom edge of the screen itself (not laid out beside the backdrop), so nothing of the page shows under it. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
        <SlideUp style={{ width: '100%', maxWidth: 512 }}>
          <View
            className="w-full overflow-hidden bg-surface-container-lowest"
            style={{ maxHeight: height * 0.92, borderTopLeftRadius: 32, borderTopRightRadius: 32, boxShadow: '0 -12px 40px -12px rgba(0,0,0,0.25)' }}
          >
            {/* Pinned: the grab handle and the close button stay put while the content scrolls beneath them. */}
            <View className="w-full items-center" style={{ height: 52 }}>
              <View className="mt-3 h-1.5 w-12 rounded-full" style={{ backgroundColor: 'rgba(197,197,217,0.6)' }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('premium.close')}
                hitSlop={6}
                onPress={close}
                className="absolute h-9 w-9 items-center justify-center rounded-full bg-surface-container"
                style={{ right: 16, top: 8 }}
              >
                <Icon name="close" size={20} color={colors['on-surface-variant']} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <View className="items-center px-space-md pb-space-sm">
                <View className="mb-3">
                  <Glow color="rgba(222,224,255,0.7)" size={96} style={{ position: 'absolute', transform: [{ scale: 1.15 }] }} />
                  <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-surface-container-low p-2" style={{ boxShadow: shadowSm }}>
                    <Image source={images.locked} contentFit="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel="Ollie holding a padlock" />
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

            {/* The actions sit in the sheet's own footer: the home-indicator space is part of the sheet, kept modest so the buttons are not stranded in white. */}
            <View className="gap-1 px-space-md pt-space-sm" style={{ paddingBottom: Math.max(insets.bottom - 8, 16), boxShadow: '0 -8px 16px -8px rgba(0,0,0,0.06)' }}>
              <TactileButton label={t('paywall.see')} tone="pill" radius={16} edgeColor={colors['on-primary-fixed-variant']} trailingIcon="arrow_forward" onPress={() => router.replace('/premium')} />
              <Pressable accessibilityRole="button" onPress={close} className="h-11 items-center justify-center rounded-2xl">
                <Text variant="label-md" className="text-on-surface-variant">
                  {t('paywall.later')}
                </Text>
              </Pressable>
            </View>
          </View>
        </SlideUp>
      </View>
    </View>
  );
}
