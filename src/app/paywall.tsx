import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Ico, KCard, LinkBtn, Row, SheetBody, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SlideUp } from '@/components/ui/motion';
import { premiumPerks } from '@/data/premium';
import { useT } from '@/i18n';

/** Opened when a free student taps something that is part of Premium. A dimmed backdrop with a bottom sheet, as a transparent modal. */
/** The perks' pictures, as on the Premium page. */
const PERK_ART: (ArtName | undefined)[] = ['premium-papers', 'premium-download'];

export default function PaywallScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const { height } = useWindowDimensions();
  // Opened from a link there may be nothing behind it to go back to: then it closes to the home tab.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: p.scrim }}>
      {/* The dimmed page: a tap anywhere outside the sheet closes it. */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('paywall.dismiss')} onPress={close} style={StyleSheet.absoluteFill} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
        <SlideUp style={{ width: '100%', maxWidth: 512 }}>
          <SheetBody style={{ maxHeight: height * 0.92, gap: 12 }}>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={{ gap: 14, alignItems: 'center' }}>
              <Image source={images.locked} contentFit="contain" style={{ width: 120, height: 120 }} accessibilityLabel="Ollie holding a padlock" />
              <T k="h1" center accessibilityRole="header">
                {t('paywall.title')}
              </T>
              <T k="b" center color={p.sub} style={{ maxWidth: 340 }}>
                {t('paywall.body')}
              </T>
              <Col gap={10} style={{ alignSelf: 'stretch' }}>
                {premiumPerks.map((f, i) => (
                  <KCard key={f.title} tight flat>
                    <Row gap={12} top>
                      {PERK_ART[i] ? <ArtIcon name={PERK_ART[i]!} size={44} /> : <Ico tone={i % 2 === 0 ? 'violet' : 'rose'} icon={f.icon} />}
                      <Col gap={2} f1>
                        <T w="800">{t(f.title)}</T>
                        <T k="sm" color={p.sub}>
                          {t(f.text)}
                        </T>
                      </Col>
                    </Row>
                  </KCard>
                ))}
              </Col>
            </ScrollView>
            <View style={{ gap: 4 }}>
              <Btn tone="gold" label={t('paywall.see')} trailingIcon="arrow_forward" onPress={() => router.replace('/premium')} />
              <LinkBtn center color={p.sub} label={t('paywall.later')} onPress={close} />
            </View>
          </SheetBody>
        </SlideUp>
      </View>
    </View>
  );
}
