import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { alwaysFree, premiumPerks } from '@/data/premium';
import { LEGAL } from '@/legal/documents';
import { refreshPremium } from '@/premium/refresh';
import { isPremiumNow, usePremiumStore } from '@/premium/store';
import { getAuthProvider } from '@/sync/auth';
import { colors, liftOnDark, shadowMd, shadowSm } from '@/theme';

const dateText = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** An e-mail asking for early access. It carries the student's account id, which is what we need to switch Premium on for them. */
function askForEarlyAccess() {
  const id = getAuthProvider()?.userId() ?? null;
  const body = `Hello BoshPlus,\n\nI would like early access to Premium.\n${id ? `My account id: ${id}\n` : ''}\nThank you!`;
  const url = `mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent('BoshPlus Premium early access')}&body=${encodeURIComponent(body)}`;
  Linking.openURL(url).catch(() => Alert.alert('Ask for early access', `Write to ${LEGAL.contactEmail}`));
}

export default function PremiumScreen() {
  const router = useRouter();
  const state = usePremiumStore();
  const active = isPremiumNow(state);

  // Opening this screen asks the server again, so a Premium granted a minute ago shows at once.
  useEffect(() => {
    void refreshPremium();
  }, []);

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      header={
        <>
          <View className="flex-row items-center gap-space-sm">
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-full">
              <Icon name="close" size={24} color={colors['on-surface-variant']} />
            </Pressable>
            <Image source={images.logo} contentFit="contain" style={{ height: 30, width: 30 }} />
            <Text variant="headline-sm" className="ml-space-xs tracking-tight">
              BoshPlus
            </Text>
          </View>
        </>
      }
      bottomPad={24}
    >
      <View className="gap-space-lg px-margin pb-space-md pt-space-md">
        <View className="overflow-hidden rounded-2xl p-space-lg" style={{ boxShadow: shadowMd }}>
          <LinearGradient colors={[colors['primary-container'], colors.primary, colors.tertiary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <Glow color="rgba(253,199,58,0.2)" size={120} style={{ position: 'absolute', right: -40, bottom: -40 }} />
          <View className="flex-row items-center justify-between gap-space-md">
            <View className="min-w-0 flex-1">
              <Text variant="headline-md" className="text-white">
                BoshPlus Premium
              </Text>
              <Text variant="body-md" className="mt-1 text-on-primary-container" style={{ opacity: 0.95 }}>
                More practice papers and PDF downloads, for when you want more.
              </Text>
            </View>
            <View className="h-20 w-20 items-center justify-center rounded-full p-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
              <Image source={images.premium} contentFit="contain" style={{ width: '100%', height: '100%' }} />
            </View>
          </View>
        </View>

        {active ? (
          <Surface elevation="sm" className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: '#34d399' }}>
            <View className="flex-row items-center gap-2">
              <Icon name="verified" size={22} color="#065f46" />
              <Text variant="headline-sm" style={{ color: '#065f46' }}>
                You have Premium
              </Text>
            </View>
            <Text variant="body-md" className="text-on-surface-variant">
              {state.expiresAt ? `Active until ${dateText(state.expiresAt)}.` : 'It has no end date.'}
            </Text>
          </Surface>
        ) : (
          <Surface elevation="sm" className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center gap-2">
              <Icon name="schedule" size={22} color={colors.secondary} />
              <Text variant="headline-sm">Premium is not on sale yet</Text>
            </View>
            <Text variant="body-md" className="text-on-surface-variant">
              We are setting up payment with MTN Mobile Money and Orange Money. Until then, Premium is given to students who help us test the app.
            </Text>
            <View className="pt-1">
              <TactileButton label="Ask for early access" tone="reward" radius={14} labelWeight="900" trailingIcon="mail" onPress={askForEarlyAccess} />
            </View>
          </Surface>
        )}

        <View className="gap-space-sm">
          <Text variant="headline-sm" className="px-1">
            What Premium includes
          </Text>
          <View className="gap-space-xs">
            {premiumPerks.map((perk) => (
              <Surface key={perk.title} elevation="sm" className="flex-row items-start gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
                <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: perk.bg }}>
                  <Icon name={perk.icon} size={24} color={liftOnDark(perk.fg)} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg">{perk.title}</Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {perk.text}
                  </Text>
                </View>
              </Surface>
            ))}
          </View>
        </View>

        <View className="gap-2 rounded-2xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
          <Text variant="label-lg">Free for everyone</Text>
          {alwaysFree.map((item) => (
            <View key={item} className="flex-row items-center gap-2">
              <Icon name="check_circle" size={18} color={colors.primary} />
              <Text variant="body-md" className="flex-1">
                {item}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
