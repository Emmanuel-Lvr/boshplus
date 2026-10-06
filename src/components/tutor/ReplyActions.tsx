import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { plainMaths } from '@/lib/maths-text';
import { speak, stopSpeaking, type PhoneVoice, type SpeakState } from '@/lib/speech';
import { voiceHowKey } from '@/lib/voice-help';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

function IconButton({ icon, label, active, tint, busy, onPress }: { icon: string; label: string; active?: boolean; tint?: string; busy?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      hitSlop={4}
      onPress={onPress}
      className="h-9 w-9 items-center justify-center rounded-full"
      style={{ backgroundColor: active ? (tint ?? colors['primary-fixed']) : 'transparent' }}
    >
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name={icon} size={19} color={active ? colors.primary : colors['on-surface-variant']} />}
    </Pressable>
  );
}

/** Under each of Professor Ollie's replies: listen, copy, and say whether it helped (kept on the phone). */
export function ReplyActions({ text, rating, onRate }: { text: string; rating?: 'up' | 'down'; onRate: (rating: 'up' | 'down' | undefined) => void }) {
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const natural = useSettingsStore((s) => s.naturalVoice);
  const [voice, setVoice] = useState<SpeakState>('idle');
  const [copied, setCopied] = useState(false);
  const [tip, setTip] = useState(false);

  // Leaving the screen mid-sentence stops the voice.
  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  const rate = (value: 'up' | 'down') => {
    haptic.select();
    const next = rating === value ? undefined : value;
    onRate(next);
    if (next) track('tutor_rating', { rating: next });
  };

  // Once, the first time the phone's basic voice reads an answer, say how to get a more natural one.
  const onPhoneVoice = (phone: PhoneVoice) => {
    const settings = useSettingsStore.getState();
    if (phone.tier !== 'basic' || settings.voiceTipSeen) return;
    settings.setVoiceTipSeen(true);
    setTip(true);
  };

  return (
    <View className="gap-1">
      <View className="flex-row items-center">
        <IconButton
          icon={voice === 'playing' ? 'stop' : 'volume_up'}
          label={voice === 'idle' ? t('tutor.listen') : t('tutor.stopListening')}
          active={voice !== 'idle'}
          busy={voice === 'loading'}
          onPress={() => {
            if (voice !== 'idle') {
              stopSpeaking();
              setVoice('idle');
              return;
            }
            track('tutor_listen', { natural });
            void speak(text, language, natural, setVoice, onPhoneVoice);
          }}
        />
        <IconButton
          icon={copied ? 'done' : 'content_copy'}
          label={copied ? t('tutor.copied') : t('tutor.copy')}
          active={copied}
          onPress={() => {
            haptic.tap();
            void Clipboard.setStringAsync(plainMaths(text));
            setCopied(true);
          }}
        />
        <IconButton icon="thumb_up" label={t('tutor.helpful')} active={rating === 'up'} onPress={() => rate('up')} />
        <IconButton icon="thumb_down" label={t('tutor.confusing')} active={rating === 'down'} tint={colors['error-container']} onPress={() => rate('down')} />
      </View>
      {tip ? (
        <View className="gap-1 rounded-xl bg-surface-container px-3 py-2">
          <View className="flex-row items-start gap-2">
            <Icon name="record_voice_over" size={18} color={colors.primary} />
            <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
              {t('voice.basic')} {t(voiceHowKey)}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('voice.gotIt')} hitSlop={8} onPress={() => setTip(false)} className="self-end">
            <Text variant="label-md" weight="700" style={{ color: colors.primary }}>
              {t('voice.gotIt')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
