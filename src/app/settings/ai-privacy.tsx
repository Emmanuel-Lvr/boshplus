import { useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { ActionRow, Group, NavRow, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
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
    <SettingsPage title={t('settings.sectionAi')}>
      <Group label={t('settings.aiGroup')} note={t('settings.aiNote')}>
        <ToggleRow icon="auto_awesome" tone="tertiary" title={t('settings.ai')} help={t('settings.aiHelp')} value={aiConsent} onChange={setAiConsent} />
        <ToggleRow icon="insights" tone="neutral" title={t('settings.analytics')} help={t('settings.analyticsHelp')} value={analytics} onChange={setAnalytics} />
      </Group>
      <Group label={t('settings.dataGroup')} index={1}>
        <ActionRow icon="delete" title={t('settings.clear')} danger onPress={clearAiData} />
        <NavRow icon="policy" tone="neutral" title={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
      </Group>
    </SettingsPage>
  );
}
