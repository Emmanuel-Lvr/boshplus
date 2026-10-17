import { ChoiceRow, Group, SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore, type Language } from '@/store/settings';

const LANGUAGES: { id: Language; label: string; detail: string }[] = [
  { id: 'en', label: 'English', detail: 'English' },
  { id: 'fr', label: 'Français', detail: 'French' },
];

/** Language: the words of the app. Each language is written in itself, so it can always be found. */
export default function LanguageSettings() {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  return (
    <SettingsPage title={t('settings.language')}>
      <Group note={t('settings.languageNote')}>
        {LANGUAGES.map((l) => (
          <ChoiceRow
            key={l.id}
            title={l.label}
            detail={l.id === language ? undefined : l.detail}
            selected={language === l.id}
            onPress={() => {
              haptic.select();
              useSettingsStore.getState().setLanguage(l.id);
            }}
          />
        ))}
      </Group>
    </SettingsPage>
  );
}
