import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { phoneVoice, speak, stopSpeaking, type PhoneVoice, type SpeakState } from '@/lib/speech';
import { voiceHowKey } from '@/lib/voice-help';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

/** Which of the phone's own voices reads answers, whether it sounds natural, and how to get a better one. */
export function PhoneVoiceInfo() {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const [info, setInfo] = useState<PhoneVoice | null>(null);
  const [state, setState] = useState<SpeakState>('idle');

  // Looked up again whenever the student comes back to the app, so a voice they just downloaded shows at once.
  useEffect(() => {
    let live = true;
    const load = () => void phoneVoice(language).then((voice) => live && setInfo(voice));
    load();
    const sub = AppState.addEventListener('change', (next) => next === 'active' && load());
    return () => {
      live = false;
      sub.remove();
      stopSpeaking();
    };
  }, [language]);

  if (!info) return null;
  const playing = state !== 'idle';
  return (
    <View className="gap-1.5">
      <Text variant="label-lg" weight="700">
        {t('settings.phoneVoice')}
      </Text>
      <Text variant="body-sm" className="text-on-surface-variant">
        {info.name ? t('settings.phoneVoiceUsing', { name: info.name }) : t('settings.phoneVoiceDefault')}{' '}
        {info.tier === 'basic' ? `${t('settings.phoneVoiceBasic')} ${t(voiceHowKey)}` : t('settings.phoneVoiceGood')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptic.tap();
          if (playing) {
            stopSpeaking();
            setState('idle');
          } else {
            void speak(t('settings.phoneVoiceSample'), language, false, setState);
          }
        }}
        className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high"
      >
        <Icon name={playing ? 'stop' : 'volume_up'} size={18} color={colors.primary} />
        <Text variant="label-md" weight="700" style={{ color: colors.primary }}>
          {playing ? t('tutor.stopListening') : t('settings.phoneVoiceHear')}
        </Text>
      </Pressable>
    </View>
  );
}
