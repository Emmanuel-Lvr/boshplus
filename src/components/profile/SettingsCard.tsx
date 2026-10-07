import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, Switch, View } from 'react-native';

import { Surface } from '@/components/ui/Surface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { phoneVoice, speak, stopSpeaking, type PhoneVoice, type SpeakState } from '@/lib/speech';
import { voiceHowKey } from '@/lib/voice-help';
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

/** Which of the phone's own voices reads answers, whether it sounds natural, and how to get a better one. */
function PhoneVoiceInfo() {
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

/** Language, AI consent, anonymous analytics, and deleting the AI data kept on the phone. */
export function SettingsCard() {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const analytics = useSettingsStore((s) => s.analytics);
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);
  const ollieTips = useSettingsStore((s) => s.ollieTips);
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const { setLanguage, setAiConsent, setAnalytics, setNaturalVoice, setSoundEffects, setOllieTips, setTutorMode } = useSettingsStore.getState();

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
      <PhoneVoiceInfo />
      <Row
        title={t('settings.sounds')}
        help={t('settings.soundsHelp')}
        value={soundEffects}
        onChange={(on) => {
          setSoundEffects(on);
          // Turning them on plays one, so the student hears what they asked for.
          if (on) playSound('correct');
        }}
      />
      <Row title={t('settings.tutorHints')} help={t('settings.tutorHintsHelp')} value={tutorMode === 'guided'} onChange={(on) => setTutorMode(on ? 'guided' : 'direct')} />
      <Row title={t('settings.ollieTips')} help={t('settings.ollieTipsHelp')} value={ollieTips} onChange={setOllieTips} />
      <Row title={t('settings.analytics')} help={t('settings.analyticsHelp')} value={analytics} onChange={setAnalytics} />

      <Pressable accessibilityRole="button" onPress={clear} className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high">
        <Icon name="delete" size={18} color={colors.error} />
        <Text variant="label-md" weight="700" style={{ color: colors.error }}>
          {t('settings.clear')}
        </Text>
      </Pressable>

      <View className="flex-row justify-center gap-space-md">
        <Pressable accessibilityRole="link" onPress={() => router.push('/privacy')} hitSlop={8}>
          <Text variant="label-md" className="text-primary">
            {t('settings.privacyPolicy')}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/terms')} hitSlop={8}>
          <Text variant="label-md" className="text-primary">
            {t('settings.terms')}
          </Text>
        </Pressable>
      </View>
    </Surface>
  );
}
