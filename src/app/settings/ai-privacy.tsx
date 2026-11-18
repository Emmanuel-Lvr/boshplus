import { useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { ActionRow, Group, NavRow, SettingsHero, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useScanStore } from '@/store/scan';
import { useSettingsStore } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';

/** AI & privacy: the AI features and usage statistics (both opt-in), removing the AI data on this phone, and the Privacy Policy. */
export default function AiPrivacySettings() {
  const t = useT();
  const router = useRouter();
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const analytics = useSettingsStore((s) => s.analytics);
  const { setAiConsent, setAnalytics } = useSettingsStore.getState();

  const clearAiData = () =>
    Alert.alert(t('settings.clearTitle'), t('settings.clearBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.clearYes'),
        style: 'destructive',
        onPress: () => {
          useTutorStore.getState().clearAll();
          useScanStore.setState({ history: [] });
          haptic.success();
          Alert.alert(t('settings.cleared'));
        },
      },
    ]);

  return (
    <SettingsPage title={t('settings.sectionAi')} crumb={t('settings.crumb')}>
      <SettingsHero tone="teal" picture={ICON_ART['icon-safe']} title={t('settings.controlTitle')} body={t('settings.controlBody')} />
      <Group label={t('settings.aiGroup')} note={t('settings.aiNote')}>
        <ToggleRow icon="auto_awesome" art="ui-sparkles" tone="tertiary" title={t('settings.ai')} help={t('settings.aiHelp')} value={aiConsent} onChange={setAiConsent} />
      </Group>
      <Group label={t('settings.dataGroup')} index={1}>
        <ToggleRow icon="bar_chart" art="icon-stats" tone="primary" title={t('settings.analytics')} help={t('settings.analyticsHelp')} value={analytics} onChange={setAnalytics} />
        <ActionRow icon="delete" art="icon-delete" title={t('settings.clear')} danger onPress={clearAiData} />
      </Group>
      <Group label={t('settings.rulesGroup')} index={2}>
        <NavRow icon="policy" art="icon-safe" tone="neutral" title={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
      </Group>
    </SettingsPage>
  );
}
