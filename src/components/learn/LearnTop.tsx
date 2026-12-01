import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, IconBtn, K, KCard, Ms, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';

/* The top of Learn, board "A · Path first": the subject and unit, the unit banner with its progress, small chips for the
   weekly goal and review, and one slim strip for whatever is different today (offline, new lessons, welcome back…). */

/** Subject picture (opens Your subjects), subject and unit (opens the unit list), and Search. */
export function LearnHeader({ picture, icon, accent, tag, title, onSubjects, onUnits, onSearch, subjectsLabel, unitsLabel }: { picture: ImageSource | number | null; icon: string; accent: string; tag: string; title: string; onSubjects: () => void; onUnits: () => void; onSearch: () => void; subjectsLabel: string; unitsLabel: string }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={subjectsLabel} onPress={onSubjects} hitSlop={4}>
        {picture ? (
          <Image source={picture} contentFit="cover" style={{ width: 48, height: 48, borderRadius: 14 }} accessibilityIgnoresInvertColors />
        ) : (
          <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: accent }}>
            <Icon name={icon} size={26} color="#ffffff" />
          </View>
        )}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={unitsLabel} onPress={onUnits} style={{ flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' }}>
        <T k="tag" color={p.primary} numberOfLines={1}>
          {tag}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <T k="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flexShrink: 1 }}>
            {title}
          </T>
          <Ms name="expand_more" color={p.text} />
        </View>
      </Pressable>
      <IconBtn solid icon="search" label={t('lx.search')} onPress={onSearch} />
    </View>
  );
}

/** The unit's banner: what it covers, its lessons done, and the whole course in one line. A unit with its own world (board
    "Unit worlds") shows its scene and colour; any other unit keeps deep blue with Ollie reading. */
/** A unit's offline state on its banner (board "Save a unit for offline"): only for units with lessons approved after the app was built. */
export type BannerOffline = { state: 'need'; count: number; size: string; onSave: () => void } | { state: 'saving'; done: number; total: number } | { state: 'saved' };

export function UnitBanner({
  tag,
  blurb,
  done,
  total,
  courseLine,
  world,
  offline,
}: {
  tag: string;
  blurb: string;
  done: number;
  total: number;
  courseLine: string;
  world?: { picture: number; bg: string; edge: string; sub: string; label: string } | null;
  offline?: BannerOffline | null;
}) {
  const t = useT();
  const p = kp();
  const sub = world?.sub ?? p.heroSub;
  return (
    <View
      style={{
        gap: 12,
        paddingVertical: 16,
        paddingLeft: 18,
        paddingRight: 12,
        borderRadius: 22,
        backgroundColor: world?.bg ?? p.hero,
        boxShadow: `0 5px 0 0 ${world?.edge ?? p.heroEdge}`,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T k="tag" color={K.gold} numberOfLines={2} style={{ flexShrink: 1 }}>
              {tag}
            </T>
            {offline?.state === 'saved' ? (
              <View
                accessible
                accessibilityLabel={t('lp.suSavedA11y')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingLeft: 4, paddingRight: 8, borderRadius: 999, backgroundColor: p.mintBg }}
              >
                <ArtIcon name="icon-offline-ready" size={18} />
                <T k="tag" color={p.mintInk}>
                  {t('lp.suSaved')}
                </T>
              </View>
            ) : null}
          </View>
          <T k="sm" color={sub} numberOfLines={2}>
            {blurb}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={t('ln.ofLessons', { done, total })}
              style={{ flex: 1, height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}
            >
              <View style={{ width: `${total ? (done / total) * 100 : 0}%`, height: '100%', borderRadius: 999, backgroundColor: K.gold }} />
            </View>
            <T k="sm" w="900" color="#ffffff">
              {t('lp.ofShort', { done, total })}
            </T>
          </View>
          <T k="sm" size={12} lh={16} color={sub}>
            {courseLine}
          </T>
        </View>
        {world ? (
          <Image source={world.picture} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel={world.label} accessibilityIgnoresInvertColors />
        ) : (
          <MascotImage source={images.reading} contentFit="contain" style={{ width: 96, height: 100 }} accessibilityLabel={t('lx.ollieReading')} />
        )}
      </View>
      {offline?.state === 'need' ? (
        <View style={{ gap: 10, paddingRight: 6 }}>
          <T k="sm" color={sub}>
            {offline.count === 1 ? t('lp.suNeed1') : t('lp.suNeed', { n: offline.count })}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('lp.suSave', { size: offline.size })}
            onPress={offline.onSave}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 14, backgroundColor: '#ffffff', boxShadow: '0 4px 0 0 #c3c7ff' }}
          >
            <ArtIcon name="premium-download" size={24} />
            <T k="b" w="900" color="#183ce6">
              {t('lp.suSave', { size: offline.size })}
            </T>
          </Pressable>
        </View>
      ) : offline?.state === 'saving' ? (
        <View style={{ gap: 8, paddingRight: 6 }}>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('lp.suSavingA11y', { i: offline.done, n: offline.total })}
            accessibilityValue={{ min: 0, max: offline.total, now: offline.done }}
            style={{ height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}
          >
            <View style={{ width: `${offline.total ? (offline.done / offline.total) * 100 : 0}%`, height: '100%', backgroundColor: K.gold }} />
          </View>
          <T k="sm" color={sub} accessibilityLiveRegion="polite">
            {t('lp.suSaving', { i: offline.done, n: offline.total })}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** Board "Finish-by date": when the course would be finished at the weekly goal, on a line from today to the exam. */
export function FinishByCard({ tag, title, meta, a11y, at, examLabel, note, tight, onChange }: { tag: string; title: string; meta: string; a11y: string; at: number; examLabel: string; note: string | null; tight: string | null; onChange: () => void }) {
  const t = useT();
  const p = kp();
  const pct = `${Math.round(Math.min(0.94, Math.max(0.06, at)) * 100)}%` as const;
  // "Done" sits under its dot, but never over "Today" or the exam's name at the two ends of the line.
  const [lineWidth, setLineWidth] = useState(0);
  const doneLeft = Math.max(72, Math.min(lineWidth - 120, Math.min(0.94, Math.max(0.06, at)) * lineWidth - 14));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 12, padding: 16, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ArtIcon name="exam-countdown" size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <T k="tag" color={p.primary}>
              {tag.toUpperCase()}
            </T>
            <T k="h3" w="900">
              {title}
            </T>
            <T k="sm" color={p.sub}>
              {meta}
            </T>
          </View>
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={a11y} onLayout={(e) => setLineWidth(e.nativeEvent.layout.width)} style={{ height: 54 }}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 14, height: 8, borderRadius: 999, backgroundColor: p.track }} />
          <View style={{ position: 'absolute', left: 0, width: pct, top: 14, height: 8, borderRadius: 999, backgroundColor: K.blue }} />
          <View style={{ position: 'absolute', left: 0, top: 8, width: 20, height: 20, borderRadius: 999, backgroundColor: K.blue, borderWidth: 3, borderColor: p.card }} />
          <View style={{ position: 'absolute', left: pct, marginLeft: -10, top: 8, width: 20, height: 20, borderRadius: 999, backgroundColor: K.mint, borderWidth: 3, borderColor: p.card }} />
          <View style={{ position: 'absolute', right: 0, top: 6, width: 24, height: 24, borderRadius: 6, backgroundColor: K.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ms name="flag" size={16} color={K.ink} />
          </View>
          <T k="tag" color={p.primary} style={{ position: 'absolute', left: 0, top: 36 }}>
            {t('lp.fbToday').toUpperCase()}
          </T>
          <T k="tag" color={p.mintInk} style={{ position: 'absolute', left: doneLeft, top: 36 }}>
            {t('lp.fbDone').toUpperCase()}
          </T>
          <T k="tag" color={p.goldInk} style={{ position: 'absolute', right: 0, top: 36 }}>
            {examLabel.toUpperCase()}
          </T>
        </View>
        {note ? (
          <T k="sm" color={p.sub}>
            {note}
          </T>
        ) : null}
      </View>
      {tight ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: p.goldBg, boxShadow: '0 3px 0 0 #f1d98a' }}>
          <ArtIcon name="ui-clock" size={40} />
          <T k="sm" color={p.goldInk} style={{ flex: 1 }}>
            {tight}
          </T>
        </View>
      ) : null}
      {tight ? <Btn tone="soft" label={t('lp.fbChange')} onPress={onChange} /> : null}
    </View>
  );
}

/** A small chip above the path (weekly goal, review, …). */
export function LearnChip({ art, label, onPress }: { art: ArtName; label: string; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 6, paddingRight: 12, borderRadius: 999, borderWidth: 2, borderColor: p.line, backgroundColor: p.card }}>
      <ArtIcon name={art} size={26} />
      <T k="sm" w="800">
        {label}
      </T>
    </Pressable>
  );
}

/** One slim strip for something different today. Gold for good news, plain for information. */
export function StateStrip({ art, icon, picture, title, body, tone = 'plain', action, onAction, onClose, closeLabel }: { art?: ArtName; icon?: string; picture?: number; title: string; body: string; tone?: 'plain' | 'gold' | 'mint'; action?: string; onAction?: () => void; onClose?: () => void; closeLabel?: string }) {
  const p = kp();
  const bg = tone === 'gold' ? p.goldBg : tone === 'mint' ? p.mintBg : p.card;
  const fg = tone === 'gold' ? p.goldInk : tone === 'mint' ? p.mintInk : p.text;
  const sub = tone === 'plain' ? p.sub : fg;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: bg, boxShadow: `0 3px 0 0 ${tone === 'gold' ? '#f1d98a' : tone === 'mint' ? '#a7e8c6' : p.line}` }}>
      {picture ? <MascotImage source={picture} contentFit="contain" style={{ width: 52, height: 56 }} accessible={false} /> : art ? <ArtIcon name={art} size={36} /> : icon ? <Ms name={icon} size={28} color={p.sub} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T k="b" w="900" color={fg}>
          {title}
        </T>
        <T k="sm" color={sub}>
          {body}
        </T>
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
          <T k="sm" w="900" color={p.primary}>
            {action}
          </T>
        </Pressable>
      ) : null}
      {onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="close" color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Board "A subject with no lessons yet": what does work for it, and a way to a subject that has lessons. */
export function NoLessonsView({ title, body, onPractise, onPapers, onSwitch, canSwitch }: { title: string; body: string; onPractise: () => void; onPapers: () => void; onSwitch: () => void; canSwitch: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ gap: 14 }}>
      <KCard style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}>
        <MascotImage source={images.thinking} contentFit="contain" style={{ width: 132, height: 140 }} accessibilityLabel={t('lp.ollieThinking')} />
        <T k="h2" center accessibilityRole="header">
          {title}
        </T>
        <T k="b" center color={p.sub}>
          {body}
        </T>
      </KCard>
      <KCard tight onPress={onPractise} accessibilityLabel={t('lp.practiseThis')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72 }}>
        <ArtIcon name="exam-practice" size={44} />
        <View style={{ flex: 1 }}>
          <T k="b" w="900">
            {t('lp.practiseThis')}
          </T>
          <T k="sm" color={p.sub}>
            {t('lp.practiseNote')}
          </T>
        </View>
        <Ms name="chevron_right" color={p.mute} />
      </KCard>
      <KCard tight onPress={onPapers} accessibilityLabel={t('lp.papersThis')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72 }}>
        <ArtIcon name="premium-papers" size={44} />
        <View style={{ flex: 1 }}>
          <T k="b" w="900">
            {t('lp.papersThis')}
          </T>
          <T k="sm" color={p.sub}>
            {t('lp.papersNote')}
          </T>
        </View>
        <Ms name="chevron_right" color={p.mute} />
      </KCard>
      {canSwitch ? <Btn icon="swap_horiz" label={t('lp.switchToLessons')} onPress={onSwitch} /> : null}
    </View>
  );
}
