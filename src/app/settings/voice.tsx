import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { K, Ms, Note, Row, T, kp } from '@/components/kit';
import { Block, Group, SettingsHero, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { PhoneVoiceInfo } from '@/components/settings/PhoneVoiceInfo';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { playSound, type SoundName } from '@/lib/sounds';
import { groupEnabled } from '@/sound/engine';
import { CUES } from '@/sound/registry';
import { speak, stopSpeaking, type SpeakState } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';

/** Voice & sounds: reading answers aloud, which voice does it, and the app's sound effects. */
export default function VoiceSettings() {
  const t = useT();
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);
  const uiSounds = useSettingsStore((s) => s.uiSounds);
  const alertSounds = useSettingsStore((s) => s.alertSounds);
  const volume = useSettingsStore((s) => s.soundVolume);
  const { setNaturalVoice, setSoundEffects, setUiSounds, setAlertSounds, setSoundVolume } = useSettingsStore.getState();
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
  // One sound from each kind, to hear what each switch controls. A sound whose switch is off is shown dimmed.
  const SOUNDS: { name: SoundName; icon: string; art?: ArtName; colour: string; label: string }[][] = [
    [
      { name: 'correct', icon: 'check_circle', art: 'ui-done', colour: p.mintInk, label: t('settings.soundRight') },
      { name: 'wrong', icon: 'cancel', art: 'ui-wrong', colour: p.roseInk, label: t('settings.soundWrong') },
      { name: 'levelUp', icon: 'star', art: 'ui-star', colour: p.goldInk, label: t('settings.soundReward') },
    ],
    [
      { name: 'toggleOn', icon: 'touch_app', art: 'icon-tap', colour: p.cyanInk, label: t('settings.soundTap') },
      { name: 'notification', icon: 'notifications_active', art: 'icon-bell', colour: p.violetInk, label: t('settings.soundAlert') },
      { name: 'badge', icon: 'military_tech', art: 'quizmaster', colour: p.goldInk, label: t('settings.soundBadge') },
    ],
  ];
  // The volume in five steps (20 % each), and a soft tap at the new level so the student hears it.
  const level = Math.max(0, Math.min(5, Math.round((volume ?? 1) * 5)));
  const setLevel = (next: number) => {
    const clamped = Math.max(1, Math.min(5, next));
    setSoundVolume(clamped / 5);
    playSound('tap', { force: true });
  };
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
        <ToggleRow icon="record_voice_over" art="icon-read-aloud" tone="primary" title={t('settings.voice')} help={t('settings.voiceHelp')} value={naturalVoice} onChange={setNaturalVoice} />
        <Block>
          <PhoneVoiceInfo />
        </Block>
      </Group>
      <Group label={t('settings.soundsGroup')} index={1}>
        <ToggleRow
          icon="volume_up"
          art="ui-listen"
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
        {soundEffects ? <ToggleRow icon="touch_app" art="icon-tap" tone="primary" title={t('settings.uiSounds')} help={t('settings.uiSoundsHelp')} value={uiSounds} onChange={setUiSounds} /> : null}
        {soundEffects ? (
          <ToggleRow
            icon="notifications_active"
            art="icon-bell"
            tone="tertiary"
            title={t('settings.alertSounds')}
            help={t('settings.alertSoundsHelp')}
            value={alertSounds}
            onChange={(on) => {
              setAlertSounds(on);
              if (on) playSound('notification', { force: true });
            }}
          />
        ) : null}
        {soundEffects ? (
          <Block>
            <Row gap={10}>
              <T w="800" style={{ flex: 1 }}>
                {t('settings.volume')}
              </T>
              <T k="lbl" color={p.sub}>
                {`${level * 20}%`}
              </T>
            </Row>
            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={t('settings.volume')}
              accessibilityValue={{ min: 1, max: 5, now: level, text: t('settings.volumeLevel', { n: level }) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => setLevel(level + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}
            >
              <Pressable accessibilityLabel={t('settings.volumeQuiet')} hitSlop={8} onPress={() => setLevel(level - 1)} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                <Ms name="volume_down" size={22} color={p.sub} />
              </Pressable>
              {[1, 2, 3, 4, 5].map((step) => (
                <Pressable key={step} accessible={false} onPress={() => setLevel(step)} style={{ flex: 1, height: 36, justifyContent: 'flex-end' }}>
                  <View style={{ height: 10 + step * 5, borderRadius: 6, backgroundColor: step <= level ? K.blue : p.field }} />
                </Pressable>
              ))}
              <Pressable accessibilityLabel={t('settings.volumeLoud')} hitSlop={8} onPress={() => setLevel(level + 1)} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                <Ms name="volume_up" size={22} color={p.sub} />
              </Pressable>
            </View>
          </Block>
        ) : null}
      </Group>
      <View accessibilityRole="toolbar" accessibilityLabel={t('settings.hearSounds')} style={{ gap: 10, marginTop: -8 }}>
        {SOUNDS.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 10 }}>
            {row.map((x) => {
              const on = groupEnabled(CUES[x.name].group);
              return (
                <Pressable
                  key={x.name}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('settings.hearSounds')}: ${x.label}${on ? '' : `, ${t('settings.soundOff')}`}`}
                  accessibilityState={{ disabled: !on }}
                  disabled={!on}
                  onPress={() => playSound(x.name, { force: true })}
                  style={{ flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, marginBottom: 3, opacity: on ? 1 : 0.45 }}
                >
                  {x.art ? <ArtIcon name={x.art} size={26} /> : <Ms name={x.icon} fill size={20} color={x.colour} />}
                  <T k="lbl" size={13} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Note icon="volume_off">{t('settings.silentNote')}</Note>
      <T k="sm" color={p.sub} style={{ textAlign: 'center', paddingHorizontal: 16 }}>
        {t('settings.soundCredit')}
      </T>
    </SettingsPage>
  );
}
