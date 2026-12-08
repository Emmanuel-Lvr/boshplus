import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bubble, KCard, Ms, Row, T, kp } from '@/components/kit';
import { Group, SettingsHero, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { EXAM_CENTRE_ROLLOUT } from '@/exam-centre/flag';
import { useT } from '@/i18n';
import { useSettingsStore } from '@/store/settings';
import { ArtIcon } from '@/components/ui/ArtIcon';

/** Study & tutor: how Professor Ollie helps. */
export default function StudySettings() {
  const t = useT();
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const ollieTips = useSettingsStore((s) => s.ollieTips);
  const examCentreBeta = useSettingsStore((s) => s.examCentreBeta);
  const { setTutorMode, setOllieTips, setExamCentreBeta } = useSettingsStore.getState();
  const router = useRouter();
  const p = kp();
  return (
    <SettingsPage title={t('settings.rowStudy')} crumb={t('settings.crumb')}>
      <SettingsHero tone="violet" picture={images.hint} kicker={t('settings.hintsKicker')} title={t('settings.hintsTitle')} body={t('settings.hintsBody')}>
        <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
          <Bubble>
            <T k="b">{t('settings.hintsSample')}</T>
          </Bubble>
        </View>
      </SettingsHero>
      <Group label={t('settings.studyGroup')} note={t('settings.studyNote')}>
        <ToggleRow icon="lightbulb" art="ui-hint" tone="tertiary" title={t('settings.tutorHints')} help={t('settings.tutorHintsHelp')} value={tutorMode === 'guided'} onChange={(on) => setTutorMode(on ? 'guided' : 'direct')} />
        <ToggleRow icon="chat_bubble" art="icon-explain" tone="primary" title={t('settings.ollieTips')} help={t('settings.ollieTipsHelp')} value={ollieTips} onChange={setOllieTips} />
      </Group>
      {EXAM_CENTRE_ROLLOUT === 'beta' ? (
        <Group label={t('settings.previewGroup')} note={t('settings.previewNote')} index={1}>
          <ToggleRow icon="school" art="plan-exam" tone="secondary" title={t('settings.examCentre')} help={t('settings.examCentreHelp')} value={examCentreBeta} onChange={setExamCentreBeta} />
        </Group>
      ) : null}
      <KCard tight onPress={() => router.push('/academic-profile')} accessibilityRole="button" accessibilityLabel={`${t('settings.goalCard')}. ${t('settings.goalCardBody')}`}>
        <Row gap={12}>
          <ArtIcon name="alert-goal" size={48} />
          <View style={{ flex: 1 }}>
            <T k="b" w="800">
              {t('settings.goalCard')}
            </T>
            <T k="sm" color={p.sub}>
              {t('settings.goalCardBody')}
            </T>
          </View>
          <Ms name="chevron_right" color={p.mute} />
        </Row>
      </KCard>
    </SettingsPage>
  );
}
