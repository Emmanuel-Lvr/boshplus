import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Alert, Linking } from 'react-native';

import { Group, InfoRow, NavRow, SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';

/** About BoshPlus: the version, the legal pages and how to reach us. */
export default function AboutSettings() {
  const t = useT();
  const router = useRouter();
  const contact = () => {
    Linking.openURL(`mailto:${LEGAL.contactEmail}`).catch(() => Alert.alert(t('settings.contact'), LEGAL.contactEmail));
  };
  return (
    <SettingsPage title={t('settings.rowAbout')}>
      <Group label={t('settings.aboutGroup')} note={t('settings.aboutNote')}>
        <InfoRow title={t('settings.version', { version: '' }).trim()} value={Constants.expoConfig?.version ?? '1.0.0'} />
      </Group>
      <Group label={t('settings.legalGroup')} index={1}>
        <NavRow icon="policy" tone="neutral" title={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
        <NavRow icon="gavel" tone="neutral" title={t('settings.terms')} onPress={() => router.push('/terms')} />
        <NavRow icon="mail" tone="neutral" title={t('settings.contact')} detail={LEGAL.contactEmail} onPress={contact} />
      </Group>
    </SettingsPage>
  );
}
