import { Block, Group, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { PhoneVoiceInfo } from '@/components/settings/PhoneVoiceInfo';
import { useT } from '@/i18n';
import { playSound } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';

/** Voice & sounds: reading answers aloud, which voice does it, and the app's sound effects. */
export default function VoiceSettings() {
  const t = useT();
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);
  const { setNaturalVoice, setSoundEffects } = useSettingsStore.getState();
  return (
    <SettingsPage title={t('settings.sectionVoice')}>
      <Group label={t('settings.voiceGroup')}>
        <ToggleRow icon="record_voice_over" tone="primary" title={t('settings.voice')} help={t('settings.voiceHelp')} value={naturalVoice} onChange={setNaturalVoice} />
        <Block>
          <PhoneVoiceInfo />
        </Block>
      </Group>
      <Group label={t('settings.soundsGroup')} index={1}>
        <ToggleRow
          icon="volume_up"
          tone="secondary"
          title={t('settings.sounds')}
          help={t('settings.soundsHelp')}
          value={soundEffects}
          onChange={(on) => {
            setSoundEffects(on);
            // Turning them on plays one, so the student hears what they asked for.
            if (on) playSound('correct');
          }}
        />
      </Group>
    </SettingsPage>
  );
}
