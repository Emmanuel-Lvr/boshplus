import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { MomoPay } from '@/components/premium/MomoPay';
import { Icon } from '@/components/ui/Icon';
import { Glow, Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { alwaysFree, premiumPerks } from '@/data/premium';
import { t as tNow, useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';
import { payApi, type PremiumOffer } from '@/premium/pay';
import { refreshPremium } from '@/premium/refresh';
import { useSettingsStore } from '@/store/settings';
import { isPremiumNow, usePremiumStore } from '@/premium/store';
import { getAuthProvider } from '@/sync/auth';
import { colors, liftOnDark, shadowMd, shadowSm } from '@/theme';

const dateText = (iso: string) => new Date(iso).toLocaleDateString(useSettingsStore.getState().language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** An e-mail asking for early access. It carries the student's account id, which is what we need to switch Premium on for them. */
function askForEarlyAccess() {
  const id = getAuthProvider()?.userId() ?? null;
  const body = tNow('premium.mailBody', { id: id ? tNow('premium.mailId', { id }) : '' });
  const url = `mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent(tNow('premium.mailSubject'))}&body=${encodeURIComponent(body)}`;
  Linking.openURL(url).catch(() => Alert.alert(tNow('premium.ask'), LEGAL.contactEmail));
}

export default function PremiumScreen() {
  const router = useRouter();
  const t = useT();
  const state = usePremiumStore();
  const active = isPremiumNow(state);

  // Is Premium on sale? Our server says, with the price; until it does (or with no signal) the early-access card shows.
  const [offer, setOffer] = useState<PremiumOffer | null>(null);

  // Opening this screen asks the server again, so a Premium granted a minute ago shows at once.
  useEffect(() => {
    void refreshPremium();
    let live = true;
    payApi
      .offer()
      .then((o) => live && setOffer(o))
      .catch(() => live && setOffer({ available: false }));
    return () => {
      live = false;
    };
  }, []);

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      header={
        <>
          <View className="flex-row items-center gap-space-sm">
            <Pressable accessibilityRole="button" accessibilityLabel={t('premium.close')} onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-full">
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
        <Reveal index={0}>
        <View className="overflow-hidden rounded-2xl p-space-lg" style={{ boxShadow: shadowMd }}>
          <LinearGradient colors={[colors.hero, colors['hero-edge']]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <Glow color="rgba(253,199,58,0.2)" size={120} style={{ position: 'absolute', right: -40, bottom: -40 }} />
          <View className="flex-row items-center justify-between gap-space-md">
            <View className="min-w-0 flex-1">
              <Text variant="headline-md" className="text-white">
                {t('premium.name')}
              </Text>
              <Text variant="body-md" className="mt-1 text-on-primary-container" style={{ opacity: 0.95 }}>
                {t('premium.tagline')}
              </Text>
            </View>
            <View className="h-20 w-20 items-center justify-center rounded-full p-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
              <Image source={images.premium} contentFit="contain" style={{ width: '100%', height: '100%' }} />
            </View>
          </View>
        </View>
        </Reveal>

        <Reveal index={1}>
        {active ? (
          <Surface elevation="sm" className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: '#34d399' }}>
            <View className="flex-row items-center gap-2">
              <Icon name="verified" size={22} color={liftOnDark('#065f46', 0.65)} />
              <Text variant="headline-sm" style={{ color: liftOnDark('#065f46', 0.65) }}>
                {t('premium.have')}
              </Text>
            </View>
            <Text variant="body-md" className="text-on-surface-variant">
              {state.expiresAt ? t('premium.until', { date: dateText(state.expiresAt) }) : t('premium.noEnd')}
            </Text>
          </Surface>
        ) : offer?.available ? (
          <MomoPay amount={offer.amount} days={offer.days} />
        ) : (
          <Surface elevation="sm" className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center gap-2">
              <Icon name="schedule" size={22} color={colors.secondary} />
              <Text variant="headline-sm">{t('premium.notOnSale')}</Text>
            </View>
            <Text variant="body-md" className="text-on-surface-variant">
              {t('premium.notOnSaleBody')}
            </Text>
            <View className="pt-1">
              <TactileButton label={t('premium.ask')} tone="reward" radius={14} labelWeight="900" trailingIcon="mail" onPress={askForEarlyAccess} />
            </View>
          </Surface>
        )}
        </Reveal>

        <Reveal index={2} className="gap-space-sm">
          <Text variant="headline-sm" className="px-1">
            {t('premium.includes')}
          </Text>
          <View className="gap-space-xs">
            {premiumPerks.map((perk) => (
              <Surface key={perk.title} elevation="sm" className="flex-row items-start gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
                <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: perk.bg }}>
                  <Icon name={perk.icon} size={24} color={liftOnDark(perk.fg)} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg">{t(perk.title)}</Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t(perk.text)}
                  </Text>
                </View>
              </Surface>
            ))}
          </View>
        </Reveal>

        <Reveal index={3} className="gap-2 rounded-2xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
          <Text variant="label-lg">{t('premium.free')}</Text>
          {alwaysFree.map((item) => (
            <View key={item} className="flex-row items-center gap-2">
              <Icon name="check_circle" size={18} color={colors.primary} />
              <Text variant="body-md" className="flex-1">
                {t(item)}
              </Text>
            </View>
          ))}
        </Reveal>
      </View>
    </Screen>
  );
}
