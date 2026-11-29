import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert, Linking } from 'react-native';

import { images } from '@/assets';
import { Bob, Col, K, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { Group, NavRow, SettingsPage } from '@/components/settings/SettingsParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';

/** About BoshPlus: the version, a way to rate the app, the legal pages and how to reach us. */
export default function AboutSettings() {
  const t = useT();
  const p = kp();
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const contact = () => {
    Linking.openURL(`mailto:${LEGAL.contactEmail}`).catch(() => Alert.alert(t('settings.contact'), LEGAL.contactEmail));
  };
  return (
    <SettingsPage title={t('settings.rowAbout')} crumb={t('settings.crumb')}>
      <Col gap={8} style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
        <Bob>
          <Image source={images.logo} contentFit="cover" style={{ width: 96, height: 96, borderRadius: 24 }} accessibilityLabel="BoshPlus" />
        </Bob>
        <Col gap={2} style={{ alignItems: 'center' }}>
          <T k="h1">BoshPlus</T>
          <T k="tag" color={p.primary}>
            {t('settings.tagline')}
          </T>
        </Col>
        <KPill lg tone="grey" label={t('settings.version', { version }).trim()} style={{ alignSelf: 'center' }} />
        <T k="sm" center color={p.sub} style={{ maxWidth: 280 }}>
          {t('settings.aboutNote')}
        </T>
      </Col>

      <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800" onPress={() => router.push('/rate-app' as never)} accessibilityRole="button" accessibilityLabel={`${t('settings.rate')}. ${t('settings.rateBody')}`}>
        <Row gap={12}>
          <ArtIcon name="ui-star" size={44} />
          <Col f1>
            <T k="b" w="800">
              {t('settings.rate')}
            </T>
            <T k="sm" color={p.sub}>
              {t('settings.rateBody')}
            </T>
          </Col>
          <Ms name="arrow_forward" color={p.goldInk} />
        </Row>
      </KCard>

      <Group label={t('settings.rulesGroup')}>
        <NavRow icon="policy" art="icon-safe" tone="neutral" title={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
        <NavRow icon="gavel" art="icon-terms" tone="primary" title={t('settings.terms')} onPress={() => router.push('/terms')} />
      </Group>
      <Group label={t('settings.helpGroup')} index={1}>
        <NavRow icon="mail" art="icon-mail" tone="danger" title={t('settings.contact')} detail={LEGAL.contactEmail} onPress={contact} />
      </Group>
    </SettingsPage>
  );
}
