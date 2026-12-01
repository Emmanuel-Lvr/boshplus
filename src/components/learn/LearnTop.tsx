import { Image, type ImageSource } from 'expo-image';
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

/** The unit's banner: what it covers, its lessons done, and the whole course in one line. */
export function UnitBanner({ tag, blurb, done, total, courseLine }: { tag: string; blurb: string; done: number; total: number; courseLine: string }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16, paddingLeft: 18, paddingRight: 12, borderRadius: 22, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}`, overflow: 'hidden' }}>
      <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
        <T k="tag" color={K.gold} numberOfLines={2}>
          {tag}
        </T>
        <T k="sm" color={p.heroSub} numberOfLines={2}>
          {blurb}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <View accessible accessibilityRole="progressbar" accessibilityLabel={t('ln.ofLessons', { done, total })} style={{ flex: 1, height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
            <View style={{ width: `${total ? (done / total) * 100 : 0}%`, height: '100%', borderRadius: 999, backgroundColor: K.gold }} />
          </View>
          <T k="sm" w="900" color="#ffffff">
            {t('lp.ofShort', { done, total })}
          </T>
        </View>
        <T k="sm" size={12} lh={16} color={p.heroSub}>
          {courseLine}
        </T>
      </View>
      <MascotImage source={images.reading} contentFit="contain" style={{ width: 96, height: 100 }} accessibilityLabel={t('lx.ollieReading')} />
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
        <ArtIcon name="ui-hint" size={44} />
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
        <ArtIcon name="plan-exam" size={44} />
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
