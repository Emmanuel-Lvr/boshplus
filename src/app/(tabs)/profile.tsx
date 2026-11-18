import type { AcademicPath } from '@/academic/types';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { getSpecialization, pathInfo } from '@/academic';
import { Bar, Col, Grid, Hero, Ico, IconBtn, K, KCard, KPill, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { MasteryRowView } from '@/components/profile/MasteryRowView';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useActivity } from '@/community/activity';
import { getActiveCourse } from '@/content';
import { levelTitle } from '@/data/home';
import { badgeList, courseMasteryRow, masteryRows, weekActivity } from '@/data/profile';
import { useT } from '@/i18n';
import { addDays, dayKey } from '@/lib/progress';
import { formatDuration, weekStart } from '@/lib/study-time';
import { usePremium } from '@/premium/store';
import { rankArt } from '@/ranks';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress, useUserStore } from '@/store/user';

/** Tallest bar in the week chart, in points. */
const BAR_MAX = 72;

/** One number of the week: a filled icon, the value, and what it counts. */
function WeekStat({ icon, color, value, label }: { icon: string; color: string; value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ alignItems: 'center', gap: 2 }}>
      <Ms name={icon} color={color} fill />
      <T k="num" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={kp().sub} numberOfLines={2}>
        {label}
      </T>
    </View>
  );
}

/**
 * Profile: who the student is and their level, one card for the week (streak, XP, study time and the XP each day), their
 * subject mastery and badges, and one list of everything else. Settings is the gear in the header.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const avatar = useUserStore((s) => s.avatar);
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const premium = usePremium();
  const news = useActivity();
  const { name, streak, level, xp, xpForNextLevel, totalXp } = progress;
  const bestScores = usePapersStore((st) => st.best);
  const mistakeItems = useMistakesStore((st) => st.items);
  const studyDays = useStudyLog((s) => s.days);
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization);
  const pathLine = specialization ? `${info.short} · ${specialization.title}` : info.label;

  const week = useMemo(() => weekActivity(progress.daily), [progress.daily]);
  const weekXp = week.days.reduce((sum, d) => sum + (d.future ? 0 : d.xp), 0);
  const weekMinutes = useMemo(() => {
    const today = dayKey();
    const byDay = minutesByDay(studyDays);
    const start = weekStart(today);
    let total = 0;
    for (let day = start; day <= today; day = addDays(day, 1)) total += byDay[day] ?? 0;
    return total;
  }, [studyDays]);

  const mastery = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    const lessonRow = course ? courseMasteryRow(course, progress.lessonIds, progress.scores) : null;
    return [...(lessonRow ? [lessonRow] : []), ...masteryRows(profile.path, bestScores, mistakeItems)];
  }, [profile.path, profile.subjects, profile.specialization, bestScores, mistakeItems, progress.lessonIds, progress.scores]);
  const badges = badgeList(progress);

  const p = kp();
  const earned = badges.filter((b) => !b.locked).length;
  const nextBadge = badges.find((b) => b.locked);

  return (
    <Screen bottomPad={24}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
        <Row between style={{ height: 48 }}>
          <T k="h1" accessibilityRole="header">
            {t('pf.title')}
          </T>
          <IconBtn solid icon="settings" label={t('pf.settings')} onPress={() => router.push('/settings')} />
        </Row>

        {/* 1. The student: picture, name, level, path and how far to the next level */}
        <Rise>
          <Hero style={{ gap: 14 }}>
            <Row gap={14}>
              {/* The student's own picture: tapping it opens the picker. */}
              <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={() => setPickingAvatar(true)} hitSlop={6}>
                <View style={{ borderRadius: 999, borderWidth: 3, borderColor: K.gold, padding: 2 }}>
                  <StudentAvatar id={avatar} size={84} />
                </View>
                <Ico fill="gold" size="sm" round icon="edit" iconSize={16} style={{ position: 'absolute', right: -4, bottom: -4, width: 32, height: 32 }} />
              </Pressable>
              <Col gap={4} f1>
                <T k="h2" color="#ffffff" numberOfLines={1}>
                  {name}
                </T>
                <T k="sm" color={p.heroSub} numberOfLines={2}>
                  {pathLine}
                </T>
                <Row gap={6} wrap style={{ marginTop: 4 }}>
                  <KPill fill="gold" label={t('pf.level', { n: level })} />
                  <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} hitSlop={6}>
                    <KPill bg="rgba(255,255,255,0.16)" fg="#ffffff" label={premium ? t('profile.premium') : t('profile.freeShort')} upper />
                  </Pressable>
                </Row>
              </Col>
              <Image source={rankArt(level)} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel={t('pf.rank', { title: levelTitle(level).title })} />
            </Row>
            <Col gap={6}>
              <Row between>
                <T k="lbl" color="#ffffff">{`${totalXp.toLocaleString('en-US')} XP`}</T>
                <T k="lbl" color={p.heroSub}>
                  {t('profile.xpToLevel', { n: Math.max(0, xpForNextLevel - xp).toLocaleString('en-US'), level: level + 1 })}
                </T>
              </Row>
              <Bar tone="gold" thick track="rgba(255,255,255,0.18)" value={(xp / xpForNextLevel) * 100} />
            </Col>
          </Hero>
        </Rise>

        {/* 2. This week: streak, XP, study time and the XP each day */}
        <Rise delay={60}>
          <KCard style={{ gap: 12 }}>
            <Row between>
              <T k="h3" accessibilityRole="header">
                {t('profile.thisWeek')}
              </T>
              <LinkBtn label={t('profile.studyTimeTitle')} trailingIcon="chevron_right" onPress={() => router.push('/study-time')} />
            </Row>
            <Grid cols={3}>
              <WeekStat icon="local_fire_department" color={K.orange} value={String(streak)} label={t('profile.dayStreak')} />
              <WeekStat icon="bolt" color={K.xp} value={weekXp.toLocaleString('en-US')} label={t('profile.xpEarned')} />
              <WeekStat icon="schedule" color={p.primary} value={formatDuration(weekMinutes)} label={t('profile.studied')} />
            </Grid>
            <View accessible accessibilityRole="image" accessibilityLabel={`${t('profile.weekChart')}. ${week.days.filter((d) => !d.future).map((d) => d.tip).join('. ')}`} style={{ height: (weekXp > 0 ? BAR_MAX : 28) + 22, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {week.days.map((d) => {
                const empty = d.future || d.xp === 0;
                const height = empty ? 6 : Math.max(10, Math.round((d.pct / 100) * BAR_MAX));
                return (
                  <View key={d.key} style={{ flex: 1, gap: 4, alignItems: 'stretch', justifyContent: 'flex-end' }}>
                    <View style={{ height, borderRadius: 8, backgroundColor: empty ? p.track : d.today ? K.blue : K.gold }} />
                    <T k="tag" center color={d.today ? p.primary : p.sub}>
                      {d.key.charAt(0)}
                    </T>
                  </View>
                );
              })}
            </View>
            {weekXp === 0 ? (
              <T k="sm" center color={p.sub}>
                {t('profile.weekEmpty')}
              </T>
            ) : null}
          </KCard>
        </Rise>

        {/* 3. Subject mastery */}
        <Col gap={10}>
          <Sect title={t('pf.mastery')} />
          {mastery.length === 0 ? (
            <KCard flat>
              <Row gap={12}>
                <ArtIcon name="plan-paper" size={44} />
                <T k="sm" color={p.sub} style={{ flex: 1 }}>
                  {t('pf.masteryEmpty', { short: info.short })}
                </T>
                <LinkBtn label={t('pf.start')} onPress={() => router.push('/past-questions')} />
              </Row>
            </KCard>
          ) : (
            <List>
              {mastery.map((m, i) => (
                <MasteryRowView key={m.name} row={m} index={i} last={i === mastery.length - 1} />
              ))}
            </List>
          )}
        </Col>

        {/* 4. Badges */}
        <KCard style={{ gap: 12 }}>
          <Row between>
            <T k="h3" accessibilityRole="header">
              {t('pf.badges')}
            </T>
            <KPill tone="gold" label={t('pf.badgesOf', { n: earned, total: badges.length })} />
          </Row>
          <Grid cols={4}>
            {badges.map((b) => (
              <View key={b.label} accessible accessibilityLabel={`${b.label}. ${b.status}`} style={{ alignItems: 'center', gap: 6 }}>
                {b.locked ? (
                  <View style={{ width: 56, height: 56, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: p.field, alignItems: 'center', justifyContent: 'center' }}>
                    <Ms name="lock" color={p.mute} />
                  </View>
                ) : (
                  <ArtIcon name={b.id} size={56} />
                )}
                <T k="tag" center color={b.locked ? p.mute : p.text}>
                  {b.label}
                </T>
              </View>
            ))}
          </Grid>
          {nextBadge ? (
            <T k="sm" color={p.sub}>
              {t('pf.nextBadge', { label: nextBadge.label, status: nextBadge.status })}
            </T>
          ) : null}
        </KCard>

        {/* 5. Everything else, in one list */}
        <Col gap={10}>
          <Sect title={t('profile.more')} />
          <List>
            <MoreRow art={PATH_ART[profile.path]} icon={info.icon} tone="blue" title={t('profile.tileAcademic')} detail={pathLine} onPress={() => router.push('/academic-profile')} />
            <MoreRow art="community" title={t('profile.communityTitle')} detail={t('profile.communityBody')} pill={news.total > 0 ? t('forum.newBadge', { n: news.total }) : undefined} onPress={() => router.push('/community')} />
            <MoreRow art="study-tools" title={t('profile.toolsTitle')} detail={t('profile.toolsBody')} onPress={() => router.push('/study-tools')} />
            <MoreRow art="explore" title={t('profile.exploreTitle')} detail={t('profile.exploreBody')} onPress={() => router.push('/explore')} />
            <MoreRow art="study-plan" title={t('profile.studyPlanTitle')} detail={profile.examDate ? undefined : t('profile.planSet')} onPress={() => router.push('/study-plan')} />
            <MoreRow art="premium" title="BoshPlus Premium" detail={premium ? t('pf.premiumOn') : t('pf.premiumRow')} onPress={() => router.push('/premium')} last />
          </List>
        </Col>
      </View>

      <AvatarPicker
        visible={pickingAvatar}
        selected={avatar}
        onClose={() => setPickingAvatar(false)}
        onPick={(id) => {
          useUserStore.getState().setAvatar(id);
          setPickingAvatar(false);
        }}
      />
    </Screen>
  );
}

/** One line of the More list: a tinted icon, a title, what it holds, and an arrow (or a small pill with news). */
/** The academic-path row's picture: GCE (O and A Level), HND or BTS. */
const PATH_ART: Record<AcademicPath, ArtName> = { GCE_OL: 'path-gce', GCE_AL: 'path-gce', HND: 'path-hnd', BTS: 'path-bts' };

function MoreRow({ art, icon, tone = 'blue', title, detail, pill, last, onPress }: { art?: ArtName; icon?: string; tone?: Tone; title: string; detail?: string; pill?: string; last?: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <RowI last={last} onPress={onPress} accessibilityLabel={[title, detail, pill].filter(Boolean).join('. ')}>
      {art ? <ArtIcon name={art} size={40} /> : <Ico size="sm" tone={tone} icon={icon} />}
      <Col f1>
        <T w="800">{title}</T>
        {detail ? (
          <T k="sm" color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
      {pill ? <KPill tone="rose" label={pill} upper /> : <Ms name="chevron_right" color={p.mute} />}
    </RowI>
  );
}
