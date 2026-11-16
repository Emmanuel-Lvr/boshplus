import { Image } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bob, Bubble, Col, KCard, Ms, Note, Row, T, kp, tint, type Tone } from '@/components/kit';
import { SettingsPage } from '@/components/settings/SettingsParts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore, type Language } from '@/store/settings';

const LANGUAGES: { id: Language; code: string; label: string; detail: string; tone: Tone }[] = [
  { id: 'en', code: 'EN', label: 'English', detail: 'English', tone: 'blue' },
  { id: 'fr', code: 'FR', label: 'Français', detail: 'French', tone: 'violet' },
];

/** Language: the words of the app. Each language is written in itself, so it can always be found. */
export default function LanguageSettings() {
  const t = useT();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  return (
    <SettingsPage title={t('settings.language')} crumb={t('settings.crumb')}>
      <Row gap={12} top accessibilityLiveRegion="polite">
        <Bob>
          <Image source={images.celebrate} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
        </Bob>
        <Bubble style={{ flex: 1 }}>
          <T k="b" w="800">
            {t('settings.langHello')}
          </T>
          <T k="b">{t('settings.langLine')}</T>
        </Bubble>
      </Row>

      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {LANGUAGES.map((l) => {
          const on = language === l.id;
          const c = tint(l.tone);
          return (
            <KCard
              key={l.id}
              tight
              sel={on}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, selected: on }}
              accessibilityLabel={l.label}
              onPress={() => {
                haptic.select();
                useSettingsStore.getState().setLanguage(l.id);
              }}
            >
              <Row gap={12}>
                <View style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
                  <T k="h3" size={20} color={c.fg}>
                    {l.code}
                  </T>
                </View>
                <Col f1>
                  <T k="h3">{l.label}</T>
                  <T k="sm" color={p.sub}>
                    {l.detail}
                  </T>
                </Col>
                <Ms name={on ? 'check_circle' : 'radio_button_unchecked'} fill={on} color={on ? p.primary : p.mute} />
              </Row>
            </KCard>
          );
        })}
      </View>

      <Note icon="bolt">{t('settings.languageNote')}</Note>
    </SettingsPage>
  );
}
