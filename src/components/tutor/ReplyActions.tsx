import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ArtIcon } from '@/components/ui/ArtIcon';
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

import { quiet } from './quiet';

export function IconButton({ icon, label, active, busy, onPress, tint }: { icon: string; label: string; active?: boolean; busy?: boolean; onPress: () => void; tint?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      hitSlop={4}
      onPress={onPress}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? quiet().field : 'transparent' }}
    >
      {busy ? <ActivityIndicator size="small" color={quiet().sub} /> : <Icon name={icon} size={18} fill={active} color={active ? (tint ?? quiet().text) : quiet().mute} />}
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

  const stopVoice = () => {
    stopSpeaking();
    setVoice('idle');
  };

  return (
    <View className="gap-1">
      {voice !== 'idle' ? (
        <View accessibilityLiveRegion="polite" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 4, paddingVertical: 4, borderRadius: 999, backgroundColor: quiet().accentSoft }}>
          <ArtIcon name="icon-read-aloud" size={24} />
          <Text variant="label-md" weight="800" style={{ color: quiet().accentInk }}>
            {voice === 'loading' ? t('tc.an.voiceSoon') : t('tc.an.voice')}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('tutor.stopListening')} hitSlop={6} onPress={stopVoice} style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: quiet().ink }}>
            <View style={{ width: 8, height: 8, borderRadius: 1.5, backgroundColor: quiet().onInk }} />
            <Text variant="label-sm" weight="800" style={{ color: quiet().onInk }}>
              {t('tutor.stopListening')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <View className="flex-row flex-wrap items-center">
        <IconButton
          icon={voice === 'playing' ? 'stop' : 'volume_up'}
          label={voice === 'idle' ? t('tutor.listen') : t('tutor.stopListening')}
          active={voice !== 'idle'}
          busy={voice === 'loading'}
          onPress={() => {
            if (voice !== 'idle') return stopVoice();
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
        <View className="gap-1 rounded-xl px-3 py-2" style={{ backgroundColor: quiet().field }}>
          <View className="flex-row items-start gap-2">
            <Icon name="record_voice_over" size={18} color={quiet().accent} />
            <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
              {t('voice.basic')} {t(voiceHowKey)}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('voice.gotIt')} hitSlop={8} onPress={() => setTip(false)} className="self-end">
            <Text variant="label-md" weight="700" style={{ color: quiet().accentInk }}>
              {t('voice.gotIt')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
