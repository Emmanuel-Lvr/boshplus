import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { plainMaths } from '@/lib/maths-text';
import { playEvent } from '@/lib/sounds';
import { speak, stopSpeaking, type PhoneVoice, type SpeakState } from '@/lib/speech';
import { voiceHowKey } from '@/lib/voice-help';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

export function IconButton({ icon, label, active, busy, onPress, tint }: { icon: string; label: string; active?: boolean; busy?: boolean; onPress: () => void; tint?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      hitSlop={4}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? (tint ? `${tint}22` : colors['primary-fixed']) : 'transparent' }}
    >
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name={icon} size={20} color={active ? (tint ?? colors.primary) : colors['on-surface-variant']} />}
    </Pressable>
  );
}

/** Under each of Professor Ollie's replies: listen and copy, then any `extra` actions the screen adds. */
export function ReplyActions({ text, extra }: { text: string; extra?: ReactNode }) {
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

  // Once, the first time the phone's basic voice reads an answer, say how to get a more natural one.
  const onPhoneVoice = (phone: PhoneVoice) => {
    const settings = useSettingsStore.getState();
    if (phone.tier !== 'basic' || settings.voiceTipSeen) return;
    settings.setVoiceTipSeen(true);
    setTip(true);
  };

  return (
    <View className="gap-1">
      <View className="flex-row flex-wrap items-center">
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
            if (natural) useSettingsStore.getState().setUsedListen(true);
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
            playEvent('clipboard.copy');
            setCopied(true);
          }}
        />
        {extra}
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
