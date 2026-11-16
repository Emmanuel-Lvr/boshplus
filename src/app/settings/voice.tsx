import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { K, Ms, Note, Row, T, kp } from '@/components/kit';
import { Block, Group, SettingsHero, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { PhoneVoiceInfo } from '@/components/settings/PhoneVoiceInfo';
import { useT } from '@/i18n';
import { playSound, type SoundName } from '@/lib/sounds';
import { speak, stopSpeaking, type SpeakState } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';

/** Voice & sounds: reading answers aloud, which voice does it, and the app's sound effects. */
export default function VoiceSettings() {
  const t = useT();
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);
  const { setNaturalVoice, setSoundEffects } = useSettingsStore.getState();
  const language = useSettingsStore((s) => s.language);
  const p = kp();
  const [sample, setSample] = useState<SpeakState>('idle');
  useEffect(() => () => stopSpeaking(), []);
  const playSample = () => {
    if (sample !== 'idle') {
      stopSpeaking();
      setSample('idle');
      return;
    }
    void speak(t('settings.voiceSample'), language, naturalVoice, setSample);
  };
  const SOUNDS: { name: SoundName; icon: string; colour: string; label: string }[] = [
    { name: 'correct', icon: 'check_circle', colour: p.mintInk, label: t('settings.soundRight') },
    { name: 'wrong', icon: 'cancel', colour: p.roseInk, label: t('settings.soundWrong') },
    { name: 'levelUp', icon: 'star', colour: p.goldInk, label: t('settings.soundReward') },
  ];
  const BARS = [10, 22, 34, 18, 28, 38, 20, 12, 26, 36, 16, 30, 22, 10, 24, 32, 14, 20];
  return (
    <SettingsPage title={t('settings.sectionVoice')} crumb={t('settings.crumb')}>
      <SettingsHero tone="violet" picture={images.voice} kicker={t('settings.voiceKicker')} title={t('settings.voiceTitle')}>
        <Row gap={12}>
          <Pressable accessibilityRole="button" accessibilityLabel={sample === 'idle' ? t('settings.voicePlay') : t('settings.voiceStop')} onPress={playSample} style={{ width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: K.violet, boxShadow: '0 3px 0 0 #5a2fd6', marginBottom: 3 }}>
            <Ms name={sample === 'idle' ? 'play_arrow' : 'stop'} fill color="#ffffff" />
          </Pressable>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1, height: 40, flexDirection: 'row', alignItems: 'center', gap: 4, overflow: 'hidden', opacity: sample === 'idle' ? 0.6 : 1 }}>
            {BARS.map((h, i) => (
              <View key={i} style={{ width: 5, height: h, borderRadius: 3, backgroundColor: K.violet }} />
            ))}
          </View>
          <T k="lbl" color={p.violetInk}>
            {t('settings.sample')}
          </T>
        </Row>
      </SettingsHero>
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
      <View accessibilityRole="toolbar" accessibilityLabel={t('settings.hearSounds')} style={{ flexDirection: 'row', gap: 10, marginTop: -8 }}>
        {SOUNDS.map((x) => (
          <Pressable key={x.name} accessibilityRole="button" accessibilityLabel={`${t('settings.hearSounds')}: ${x.label}`} onPress={() => playSound(x.name)} style={{ flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, marginBottom: 3 }}>
            <Ms name={x.icon} fill size={20} color={x.colour} />
            <T k="lbl" size={13} numberOfLines={1} style={{ flexShrink: 1 }}>
              {x.label}
            </T>
          </Pressable>
        ))}
      </View>
      <Note icon="volume_off">{t('settings.silentNote')}</Note>
    </SettingsPage>
  );
}
