import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { Col, Grid, K, KCard, KPill, Ms, Ring, Row, Sect, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Moves } from '@/components/onboarding/introMotion';
import { FillBar } from '@/components/profile/PlayerCard';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import type { badgeList, MasteryRow, WeekDay } from '@/data/profile';
import { useT } from '@/i18n';
import { addDays, dayKey } from '@/lib/progress';
import { formatDuration, weekStart } from '@/lib/study-time';
import { useSettingsStore } from '@/store/settings';

/** The Profile sections under the player card: the week, the badge shelf and subject mastery. */

const CHART = 64;

function Stat({ art, value, label, onPress }: { art: ArtName; value: string; label: string; onPress?: () => void }) {
  const p = kp();
  const body = (
    <>
      <ArtIcon name={art} size={30} />
      <T k="num" lh={26} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={p.sub} numberOfLines={2}>
        {label}
      </T>
    </>
  );
  const style = { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 } as const;
  if (!onPress)
    return (
      <View accessible accessibilityLabel={`${value} ${label}`} style={style}>
        {body}
      </View>
    );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={onPress} hitSlop={8} style={style}>
      {body}
    </Pressable>
  );
}

/** Streak, XP and study time this week, over the XP of each day. */
export function WeekCard({ streak, xp, minutes, days, onStudied }: { streak: number; xp: number; minutes: number; days: WeekDay[]; onStudied: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const language = useSettingsStore((x) => x.language);
  const monday = weekStart(dayKey());
  const top = Math.max(1, ...days.map((d) => d.xp));
  const bars = days.map((d, i) => {
    const [y, m, day] = addDays(monday, i).split('-').map(Number);
    const label = new Date(y, m - 1, day).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'short' }).replace('.', '');
    return { ...d, label, h: d.xp ? Math.max(12, Math.round((d.xp / top) * CHART)) : 8 };
  });
  return (
    <Col gap={10}>
      <Sect title={t('profile.thisWeek')} />
      <KCard borderColor={p.card} style={{ gap: 14, padding: 14, borderRadius: 20 }}>
        <Row gap={8} top>
          <Stat art="ui-streak" value={String(streak)} label={t('profile.dayStreak')} />
          <Stat art="ui-xp" value={xp.toLocaleString('en-US')} label={t('profile.xpEarned')} />
          <Stat art="ui-clock" value={formatDuration(minutes)} label={t('profile.studied')} onPress={onStudied} />
        </Row>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${t('profile.weekChart')}: ${bars.filter((b) => !b.future).map((b) => `${b.label} ${b.xp} XP`).join(', ')}`}
          style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 4 }}
        >
          {bars.map((b, i) => (
            <View key={b.key} style={{ width: 38, alignItems: 'center', gap: 6 }}>
              <Moves frames={{ scaleY: [0, 1] }} duration={480} delay={120 + i * 55} origin="bottom" style={{ width: 22, height: b.h }}>
                <View
                  style={{
                    flex: 1,
                    borderRadius: b.h < 12 ? 4 : 8,
                    backgroundColor: b.future ? s.idle : !b.xp ? s.track : b.today ? K.violet : K.gold,
                    boxShadow: b.future || !b.xp ? undefined : `inset 0 -3px 0 0 ${b.today ? K.violetEdge : K.goldEdge}`,
                  }}
                />
              </Moves>
              <T k="tag" color={b.today ? s.ink : p.sub} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ textTransform: 'none', letterSpacing: 0 }}>
                {b.label}
              </T>
            </View>
          ))}
        </View>
        {xp === 0 ? (
          <T k="sm" center color={p.sub}>
            {t('profile.weekEmpty')}
          </T>
        ) : null}
      </KCard>
    </Col>
  );
}

/** The badges on a shelf, over the one tapped (or the next one to earn) and how far along it is. */
export function BadgeShelf({ badges }: { badges: ReturnType<typeof badgeList> }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const earned = badges.filter((b) => !b.locked).length;
  const [picked, setPicked] = useState<string | null>(null);
  const badge = badges.find((b) => b.id === picked) ?? badges.find((b) => b.locked) ?? badges[0];
  const [have, target] = badge.locked ? badge.status.split('/').map(Number) : [1, 1];
  return (
    <Col gap={10}>
      <Sect title={t('pf.badges')} right={<KPill fill="gold" label={t('pf.nOf', { n: earned, total: badges.length })} />} />
      <KCard borderColor={p.card} style={{ gap: 14, padding: 14, borderRadius: 20 }}>
        <Row gap={10}>
          {badges.map((b) => (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityState={{ selected: b.id === badge.id }}
              accessibilityLabel={`${b.label}. ${b.locked ? b.status : t('pf.badgeEarned')}`}
              onPress={() => setPicked(b.id)}
              style={{ flex: 1, height: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: b.id === badge.id ? K.gold : 'transparent', backgroundColor: b.locked ? s.idle : p.goldBg }}
            >
              <ArtIcon name={b.id} size={48} style={b.locked ? { opacity: 0.35 } : undefined} />
            </Pressable>
          ))}
        </Row>
        <Col gap={2} style={{ paddingTop: 12, borderTopWidth: 1, borderTopColor: s.line }}>
          <Row between gap={8}>
            <T size={14} lh={20} w="900" style={{ flexShrink: 1 }}>
              {badge.locked ? t('pf.badgeNext', { label: badge.label }) : badge.label}
            </T>
            <T size={14} lh={20} w="900" color={badge.locked ? s.ink : p.mintInk}>
              {badge.locked ? `${have} / ${target}` : t('pf.badgeEarned')}
            </T>
          </Row>
          <T k="sm" w="600" color={p.sub} style={{ marginBottom: 8 }}>
            {badge.locked ? t(`pf.badgeTodo.${badge.id}`, { n: Math.max(0, target - have), v: have }) : t(`pf.badgeGot.${badge.id}`)}
          </T>
          <FillBar key={badge.id} value={(have / Math.max(1, target)) * 100} height={10} color={badge.locked ? K.violet : K.gold} />
        </Col>
      </KCard>
    </Col>
  );
}

/** Two tiles a row: the subject's picture inside its ring, its name and how far along it is. */
export function MasteryTiles({ rows, onPress }: { rows: MasteryRow[]; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  return (
    <Grid cols={2} gap={10}>
      {rows.map((m) => {
        const art = m.subjectId ? subjectArt(m.subjectId) : undefined;
        return (
          <KCard
            key={m.name}
            tight
            borderColor={p.card}
            onPress={onPress}
            accessibilityLabel={t('pf.masteryA11y', { name: m.name, pct: m.pct, detail: `${m.badge}. ${m.quiz}. ${m.detailLeft}: ${m.detailRight}` })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, borderRadius: 20, minHeight: 80 }}
          >
            <Ring size="sm" value={m.pct} color={m.weak ? K.rose : m.fill} track={s.track}>
              {art ? <Image source={art} contentFit="contain" style={{ width: 30, height: 30 }} accessible={false} accessibilityIgnoresInvertColors /> : <Ms name="menu_book" size={22} color={s.ink} />}
            </Ring>
            <Col f1>
              <T k="lbl" w="900" numberOfLines={2}>
                {m.name}
              </T>
              <T k="h3" lh={23} color={m.weak ? p.roseInk : s.ink}>
                {`${m.pct}%`}
              </T>
              <T k="tag" color={p.sub} numberOfLines={1} style={{ textTransform: 'none', letterSpacing: 0 }}>
                {m.detailRight}
              </T>
            </Col>
          </KCard>
        );
      })}
    </Grid>
  );
}
