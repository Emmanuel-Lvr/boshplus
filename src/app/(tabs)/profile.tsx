import type { AcademicPath } from '@/academic/types';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { getSpecialization, pathInfo } from '@/academic';
import { Col, Ico, IconBtn, KCard, KPill, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, kp, type Tone } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Gift } from '@/components/invite/GiftArt';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { PlayerCard } from '@/components/profile/PlayerCard';
import { BadgeShelf, MasteryTiles, WeekCard } from '@/components/profile/ProfileSections';
import { FAMILY_COLOUR } from '@/components/setup/SetupCard';
import { useActivity } from '@/community/activity';
import { getActiveCourse } from '@/content';
import { badgeList, courseMasteryRow, masteryRows, weekActivity } from '@/data/profile';
import { useT } from '@/i18n';
import { useInvite } from '@/invite/store';
import { addDays, dayKey } from '@/lib/progress';
import { weekStart } from '@/lib/study-time';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress, useUserStore } from '@/store/user';

/**
 * Profile (canvas "BoshPlus Practice + Profile redesign"): the student's player card, which turns over to their lifetime
 * numbers; one card for the week (streak, XP, study time and the XP each day); their badges and subject mastery; and one list
 * of everything else. Settings is the gear in the header.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const avatar = useUserStore((s) => s.avatar);
  // Lifetime, so lessons from a path studied before count too.
  const lessonsDone = useUserStore((s) => s.lessonsDone.length);
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const premium = usePremium();
  const gold = useInvite((s) => !!s.state?.gold);
  const news = useActivity();
  const { name, streak, longestStreak, level, xp, xpForNextLevel, totalXp } = progress;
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

  const earned = badges.filter((b) => !b.locked).length;
  const [examYear, examMonth] = profile.examDate?.split('-').map(Number) ?? [];
  const examChip = examYear && examMonth ? `${t('setup.months').split(',')[examMonth - 1]} ${examYear}` : null;

  const p = kp();
  const s = soft();

  return (
    <Screen bottomPad={24} background={s.page}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 22 }}>
        <Row between style={{ height: 48, marginBottom: -6 }}>
          <T k="h1" size={30} lh={36} accessibilityRole="header">
            {t('pf.title')}
          </T>
          <IconBtn solid icon="settings" color={s.ink} label={t('pf.settings')} onPress={() => router.push('/settings')} />
        </Row>

        {/* 1. The player card: picture, name, rank, exam and the way to the next level; lifetime numbers on the back */}
        <PlayerCard
          name={name}
          avatar={avatar}
          level={level}
          xp={xp}
          xpForNextLevel={xpForNextLevel}
          totalXp={totalXp}
          longestStreak={longestStreak}
          lessonsDone={lessonsDone}
          badges={{ earned, total: badges.length }}
          chips={[pathLine, ...(examChip ? [examChip] : [])]}
          premium={premium}
          gold={gold}
          color={FAMILY_COLOUR[profile.path === 'HND' ? 'hnd' : profile.path === 'BTS' ? 'bts' : 'gce']}
          onPicture={() => setPickingAvatar(true)}
          onPremium={() => router.push('/premium')}
        />

        {/* 2. This week: streak, XP and study time (to the study-time page), and the XP of each day */}
        <Rise delay={60}>
          <WeekCard streak={streak} xp={weekXp} minutes={weekMinutes} days={week.days} onStudied={() => router.push('/study-time')} />
        </Rise>

        {/* 3. Badges */}
        <BadgeShelf badges={badges} />

        {/* 4. Subject mastery */}
        <Col gap={10}>
          <Sect title={t('pf.mastery')} />
          {mastery.length === 0 ? (
            <KCard borderColor={p.card} style={{ borderRadius: 20 }}>
              <Row gap={12}>
                <ArtIcon name="plan-paper" size={44} />
                <T k="sm" color={p.sub} style={{ flex: 1 }}>
                  {t('pf.masteryEmpty', { short: info.short })}
                </T>
                <LinkBtn label={t('pf.start')} color={s.ink} onPress={() => router.push('/past-questions')} />
              </Row>
            </KCard>
          ) : (
            <MasteryTiles rows={mastery} onPress={() => router.navigate('/learn')} />
          )}
        </Col>

        {/* 5. Everything else, in one list */}
        <Col gap={10}>
          <Sect title={t('profile.more')} />
          <List style={{ borderColor: p.card }}>
            <MoreRow art={PATH_ART[profile.path]} icon={info.icon} tone="blue" title={t('profile.tileAcademic')} detail={pathLine} onPress={() => router.push('/academic-profile')} />
            <MoreRow art="community" title={t('profile.communityTitle')} detail={t('profile.communityBody')} pill={news.total > 0 ? t('forum.newBadge', { n: news.total }) : undefined} onPress={() => router.push('/community')} />
            <MoreRow pic={<Gift size={36} shadow={false} style={{ marginHorizontal: 2 }} />} title={t('invite.title')} detail={t('invite.rowBody')} onPress={() => router.push('/invite')} />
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

function MoreRow({ pic, art, icon, tone = 'blue', title, detail, pill, last, onPress }: { pic?: ReactNode; art?: ArtName; icon?: string; tone?: Tone; title: string; detail?: string; pill?: string; last?: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <RowI last={last} onPress={onPress} accessibilityLabel={[title, detail, pill].filter(Boolean).join('. ')}>
      {pic ?? null}
      {pic ? null : art ? <ArtIcon name={art} size={40} /> : <Ico size="sm" tone={tone} icon={icon} />}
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
