import { Pressable, View } from 'react-native';

import { K, Ms, T, Toggle, kp } from '@/components/kit';
import { showMoment } from '@/components/moments/host';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { newLessonIds, saveLessons, sizeLabel, unitDownloads, useDownloadsStore } from '@/lessons/downloads';

/**
 * A unit's offline state in the unit list, for units that hold lessons approved after the app was built (units that came
 * with the app show nothing: they are always on the phone). Saved: a tick. Saving: the share done. Otherwise: how many are
 * new, and a Save button.
 */
export function UnitOffline({ unitId, unitTitle }: { unitId: string; unitTitle: string }) {
  const t = useT();
  const p = kp();
  const index = useDownloadsStore((s) => s.index);
  const saved = useDownloadsStore((s) => s.saved);
  const seen = useDownloadsStore((s) => s.seen);
  const saving = useDownloadsStore((s) => s.saving[unitId]);
  const info = unitDownloads(unitId, { index, saved });
  if (!info) return null;
  const fresh = newLessonIds(info.ids, { index, seen }).length;

  if (saving !== undefined) {
    return (
      <T k="tag" color={p.sub} accessibilityLiveRegion="polite">
        {t('dl.saving', { pct: Math.round(saving * 100) })}
      </T>
    );
  }
  if (info.saved === info.total) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
        {fresh ? <NewChip label={t('dl.newCount', { n: fresh })} /> : null}
        <View accessible accessibilityLabel={t('dl.savedA11y')}>
          <Ms name="download_done" color={p.mintInk} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
      {fresh ? <NewChip label={t('dl.newCount', { n: fresh })} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('dl.saveA11y', { unit: unitTitle })}, ${sizeLabel(info.bytes)}`}
        onPress={() => {
          haptic.tap();
          // Asked for by the student, so it saves on any connection.
          void saveLessons(info.ids, unitId).then((n) => {
            // Saved: the page flies into the phone (canvas "BoshPlus more app moments", board 7).
            if (n > 0) showMoment({ kind: 'offline', props: { title: unitTitle, meta: t('mo.offline.lessons', { n, size: sizeLabel(info.bytes) }), art: 'quest-lesson' } });
          });
        }}
        style={{ minHeight: 44, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderColor: p.line, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 4 }}
      >
        <Ms name="download" size={20} color={p.primary} />
        <T k="lbl" size={13} color={p.primary}>
          {t('dl.save')}
        </T>
      </Pressable>
    </View>
  );
}

function NewChip({ label }: { label: string }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: K.gold }}>
      <T k="tag" color={K.ink}>
        {label}
      </T>
    </View>
  );
}

/** The switch under the unit list: save new lessons as they arrive (on Wi-Fi only, unless that is turned off in Settings). */
export function AutoSaveRow() {
  const t = useT();
  const p = kp();
  const autoSave = useDownloadsStore((s) => s.autoSave);
  const wifiOnly = useDownloadsStore((s) => s.wifiOnly);
  const setAutoSave = useDownloadsStore((s) => s.setAutoSave);
  const any = useDownloadsStore((s) => s.index.length > 0);
  if (!any) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6, minHeight: 56 }}>
      <View style={{ flex: 1 }}>
        <T k="lbl">{t('dl.autoTitle')}</T>
        <T k="sm" color={p.sub}>
          {wifiOnly ? t('dl.autoWifi') : t('dl.autoAny')}
        </T>
      </View>
      <Toggle on={autoSave} onChange={setAutoSave} label={t('dl.autoTitle')} />
    </View>
  );
}
