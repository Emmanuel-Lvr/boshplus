import { Group, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { useSettingsStore } from '@/store/settings';

/** Study & tutor: how Professor Ollie helps. */
export default function StudySettings() {
  const t = useT();
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const ollieTips = useSettingsStore((s) => s.ollieTips);
  const { setTutorMode, setOllieTips } = useSettingsStore.getState();
  return (
    <SettingsPage title={t('settings.rowStudy')}>
      <Group label={t('settings.studyGroup')} note={t('settings.studyNote')}>
        <ToggleRow icon="lightbulb" tone="tertiary" title={t('settings.tutorHints')} help={t('settings.tutorHintsHelp')} value={tutorMode === 'guided'} onChange={(on) => setTutorMode(on ? 'guided' : 'direct')} />
        <ToggleRow icon="chat_bubble" tone="primary" title={t('settings.ollieTips')} help={t('settings.ollieTipsHelp')} value={ollieTips} onChange={setOllieTips} />
      </Group>
    </SettingsPage>
  );
}
