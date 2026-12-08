import { Alert, Pressable, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { KCard, Ms, Row, T, kp } from '@/components/kit';
import { Group, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { SubjectMark } from '@/components/tutor/SubjectMark';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { removeSubject, sizeLabel, useDownloadsStore } from '@/lessons/downloads';

/**
 * Settings › Offline lessons: the lessons approved after the app was built that are saved on this phone, how they are
 * saved (by themselves, on Wi-Fi only), and removing a subject's to free space. Lessons that came with the app are always
 * on the phone and are not listed.
 */
export default function OfflineLessonsSettings() {
  const t = useT();
  const p = kp();
  const index = useDownloadsStore((s) => s.index);
  const saved = useDownloadsStore((s) => s.saved);
  const autoSave = useDownloadsStore((s) => s.autoSave);
  const wifiOnly = useDownloadsStore((s) => s.wifiOnly);
  const { setAutoSave, setWifiOnly } = useDownloadsStore.getState();

  const savedLessons = index.filter((l) => saved[l.id]);
  const bytes = savedLessons.reduce((n, l) => n + (saved[l.id]?.bytes ?? 0) + l.pictures * 120_000, 0);
  const bySubject = new Map<string, { count: number; bytes: number }>();
  for (const l of savedLessons) {
    const have = bySubject.get(l.subjectId) ?? { count: 0, bytes: 0 };
    bySubject.set(l.subjectId, { count: have.count + 1, bytes: have.bytes + (saved[l.id]?.bytes ?? 0) + l.pictures * 120_000 });
  }
  const heading = savedLessons.length === 0 ? t('dl.summaryNone') : savedLessons.length === 1 ? t('dl.summaryOne') : t('dl.summary', { n: savedLessons.length });

  const confirmRemove = (subjectId: string, name: string) =>
    Alert.alert(t('dl.removeTitle', { subject: name }), t('dl.removeBody'), [
      { text: t('dl.cancel'), style: 'cancel' },
      { text: t('dl.removeAction'), style: 'destructive', onPress: () => removeSubject(subjectId) },
    ]);

  return (
    <SettingsPage title={t('dl.row')} crumb={t('settings.crumb')}>
      <KCard style={{ gap: 4 }} accessibilityLabel={`${heading}. ${t('dl.summaryBody', { size: sizeLabel(bytes) })}`}>
        <Row gap={12}>
          <ArtIcon name="icon-saved" size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <T k="h3">{heading}</T>
            <T k="sm" color={p.sub}>
              {t('dl.summaryBody', { size: sizeLabel(bytes) })}
            </T>
          </View>
        </Row>
      </KCard>

      <Group index={1}>
        <ToggleRow icon="download" art="premium-download" tone="primary" title={t('dl.autoTitle')} help={t('dl.autoBody')} value={autoSave} onChange={setAutoSave} />
        <ToggleRow icon="wifi" art="icon-wifi" tone="primary" title={t('dl.wifiTitle')} help={t('dl.wifiBody')} value={wifiOnly} onChange={setWifiOnly} />
      </Group>

      {bySubject.size > 0 ? (
        <Group label={t('dl.bySubject')} note={t('dl.removeNote')} index={2}>
          {[...bySubject.entries()].map(([subjectId, info]) => {
            const subject = getSubject(subjectId);
            const name = subject?.name ?? subjectId;
            return (
              <View key={subjectId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16 }}>
                <SubjectMark subjectId={subjectId} size={36} fallback="menu_book" />
                <View style={{ flex: 1 }}>
                  <T k="b" w="800">
                    {name}
                  </T>
                  <T k="sm" color={p.sub}>
                    {t('dl.unitSize', { n: info.count, size: sizeLabel(info.bytes) })}
                  </T>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('dl.remove', { subject: name })}
                  onPress={() => confirmRemove(subjectId, name)}
                  hitSlop={4}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ms name="delete" color={p.mute} />
                </Pressable>
              </View>
            );
          })}
        </Group>
      ) : null}
    </SettingsPage>
  );
}
