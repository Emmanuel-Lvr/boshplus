import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Hdr, Hero, Ico, K, KCard, KPill, List, Ms, Rise, Row, RowI, Sect, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { MomoPay } from '@/components/premium/MomoPay';
import { GameIcon } from '@/components/ui/GameIcon';
import { alwaysFree, premiumPerks } from '@/data/premium';
import { t as tNow, useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';
import { payApi, type PremiumOffer } from '@/premium/pay';
import { refreshPremium } from '@/premium/refresh';
import { isPremiumNow, usePremiumStore } from '@/premium/store';
import { useSettingsStore } from '@/store/settings';
import { getAuthProvider } from '@/sync/auth';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';

/** The perks' illustrated icons, in the order of `premiumPerks`. */
const PERK_ART: (ArtName | undefined)[] = ['premium-papers', 'premium-download'];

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
  const p = kp();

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
    <Screen tabBar={false} bottomPad={24}>
      <Hdr inset={false} title="Premium" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} backIcon="close" backLabel={t('premium.close')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero>
            <Row gap={12}>
              <Col gap={6} f1>
                <Row gap={6}>
                  <Ms name="workspace_premium" size={16} color={K.gold} fill />
                  <T k="tag" color={K.gold}>
                    Premium
                  </T>
                </Row>
                <T k="h1" color="#ffffff" accessibilityRole="header">
                  {t('premium.name')}
                </T>
                <T k="sm" color={p.heroSub}>
                  {t('premium.tagline')}
                </T>
              </Col>
              <Image source={images.premium} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityIgnoresInvertColors />
            </Row>
          </Hero>
        </Rise>

        <Rise delay={60}>
          {active ? (
            <KCard borderColor={K.mint} lipColor={K.mint} bg={p.mintBg} style={{ gap: 6 }}>
              <Row gap={8}>
                <Ms name="verified" color={p.mintInk} fill />
                <T k="h3" color={p.mintInk}>
                  {t('premium.have')}
                </T>
              </Row>
              <T k="sm" color={p.mintInk}>
                {state.expiresAt ? t('premium.until', { date: dateText(state.expiresAt) }) : t('premium.noEnd')}
              </T>
            </KCard>
          ) : offer?.available ? (
            <MomoPay amount={offer.amount} days={offer.days} />
          ) : (
            <KCard bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800" style={{ gap: 10 }}>
              <Row gap={10} top>
                <GameIcon name="timer" size={34} />
                <Col gap={4} f1>
                  <T k="h3">{t('premium.notOnSale')}</T>
                  <T k="sm" color={p.goldInk}>
                    {t('premium.notOnSaleBody')}
                  </T>
                </Col>
              </Row>
              <Btn tone="gold" icon="mail" iconFill label={t('premium.ask')} onPress={askForEarlyAccess} />
            </KCard>
          )}
        </Rise>

        <Col gap={10}>
          <Sect title={t('premium.includes')} />
          {premiumPerks.map((perk, i) => (
            <KCard key={perk.title} tight style={{ gap: 0 }}>
              <Row gap={12} top>
                {PERK_ART[i] ? <ArtIcon name={PERK_ART[i]!} size={56} /> : <Ico size="lg" tone={i % 2 === 0 ? 'violet' : 'rose'} icon={perk.icon} />}
                <Col gap={4} f1>
                  <T w="800">{t(perk.title)}</T>
                  <T k="sm" color={p.sub}>
                    {t(perk.text)}
                  </T>
                </Col>
              </Row>
            </KCard>
          ))}
        </Col>

        <Col gap={8}>
          <Sect title={t('premium.free')} right={<KPill tone="mint" label={t('pm.always')} />} />
          <List>
            {alwaysFree.map((item, i) => (
              <RowI key={item} last={i === alwaysFree.length - 1} minHeight={52}>
                <Ms name="check_circle" color={K.mint} fill />
                <T w="700" style={{ flex: 1 }}>
                  {t(item)}
                </T>
              </RowI>
            ))}
          </List>
        </Col>
      </View>
    </Screen>
  );
}
