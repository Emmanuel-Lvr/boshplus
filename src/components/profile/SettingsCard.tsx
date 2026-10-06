import { Alert, Pressable, Switch, View } from 'react-native';

import { Surface } from '@/components/ui/Surface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useScanStore } from '@/store/scan';
import { useSettingsStore, type Language } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';
import { colors } from '@/theme';

const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
];

function Row({ title, help, value, onChange }: { title: string; help: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View className="flex-row items-center gap-space-sm">
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {help}
        </Text>
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors['surface-container-highest'] }} />
    </View>
  );
}

/** Language, AI consent, anonymous analytics, and deleting the AI data kept on the phone. */
export function SettingsCard() {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const analytics = useSettingsStore((s) => s.analytics);
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const { setLanguage, setAiConsent, setAnalytics, setNaturalVoice } = useSettingsStore.getState();

  const clear = () =>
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
    <Surface className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-center gap-space-xs">
        <Icon name="shield" size={22} color={colors.primary} />
        <Text variant="headline-sm">{t('settings.title')}</Text>
      </View>

      <View className="gap-1.5">
        <Text variant="label-md" weight="700">
          {t('settings.language')}
        </Text>
        <View className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
          {LANGUAGES.map((l) => {
            const on = language === l.id;
            return (
              <Pressable
                key={l.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setLanguage(l.id);
                }}
                className="flex-1 items-center rounded-xl py-2.5"
                style={{ backgroundColor: on ? colors.primary : 'transparent' }}
              >
                <Text variant="label-lg" weight="700" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                  {l.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Row title={t('settings.ai')} help={t('settings.aiHelp')} value={aiConsent} onChange={setAiConsent} />
      <Row title={t('settings.voice')} help={t('settings.voiceHelp')} value={naturalVoice} onChange={setNaturalVoice} />
      <Row title={t('settings.analytics')} help={t('settings.analyticsHelp')} value={analytics} onChange={setAnalytics} />

      <Pressable accessibilityRole="button" onPress={clear} className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high">
        <Icon name="delete" size={18} color={colors.error} />
        <Text variant="label-md" weight="700" style={{ color: colors.error }}>
          {t('settings.clear')}
        </Text>
      </Pressable>
    </Surface>
  );
}
