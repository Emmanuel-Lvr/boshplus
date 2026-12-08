import type { AcademicPath } from '@/academic/types';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { getSpecialization, pathInfo } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { Bar, Col, Hero, Ico, IconBtn, K, KCard, KPill, LinkBtn, List, Ms, Ring, Rise, Row, RowI, Sect, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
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

/** One of the three numbers under the player card: its picture, the value, and what it counts. */
function StatTile({ art, game, value, label, onPress }: { art?: ArtName; game?: string; value: string; label: string; onPress?: () => void }) {
  const p = kp();
  return (
    <KCard tight onPress={onPress} accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12 }}>
      {art ? <ArtIcon name={art} size={32} /> : game ? <GameIcon name={game} size={28} /> : null}
      <T k="num" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={p.sub} numberOfLines={2} style={{ fontSize: 10 }}>
        {label}
      </T>
    </KCard>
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
  // The badge shown in detail: the one tapped, or the next one to earn.
  const [picked, setPicked] = useState<number | null>(null);
  const badgeAt = picked ?? Math.max(0, badges.findIndex((b) => b.locked));
  const badge = badges[badgeAt];
  const [badgeHave, badgeTarget] = badge?.locked ? badge.status.split('/').map(Number) : [0, 0];
  const badgeLeft = Math.max(0, badgeTarget - badgeHave);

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
                <View accessible accessibilityLabel={t('pf.level', { n: level })} style={{ position: 'absolute', left: -4, bottom: -4, minWidth: 32, height: 32, paddingHorizontal: 6, borderRadius: 999, borderWidth: 2, borderColor: p.hero, backgroundColor: K.blue, alignItems: 'center', justifyContent: 'center' }}>
                  <T w="900" size={15} color="#ffffff">
                    {String(level)}
                  </T>
                </View>
              </Pressable>
              <Col gap={4} f1>
                <T k="h2" color="#ffffff" numberOfLines={1}>
                  {name}
                </T>
                <T k="sm" color={p.heroSub} numberOfLines={2}>
                  {pathLine}
                </T>
                <Row gap={6} wrap style={{ marginTop: 4 }}>
                  <View accessible accessibilityLabel={t('pf.rank', { title: levelTitle(level).title })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingLeft: 4, paddingRight: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' }}>
                    <Image source={rankArt(level)} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityIgnoresInvertColors />
                    <T k="sm" w="800" color="#ffffff">
                      {levelTitle(level).title}
                    </T>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} hitSlop={6}>
                    <KPill bg="rgba(255,255,255,0.16)" fg="#ffffff" label={premium ? t('profile.premium') : t('profile.freeShort')} upper />
                  </Pressable>
                </Row>
              </Col>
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

        {/* 2. Three numbers: streak, XP this week, time studied this week (to the study-time page) */}
        <Rise delay={60}>
          <Row gap={8}>
            <StatTile art="ui-streak" value={String(streak)} label={t('profile.dayStreak')} />
            <StatTile game="bolt" value={weekXp.toLocaleString('en-US')} label={t('profile.xpEarned')} />
            <StatTile art="ui-clock" value={formatDuration(weekMinutes)} label={t('profile.studied')} onPress={() => router.push('/study-time')} />
          </Row>
        </Rise>

        {/* 3. Badges */}
        <KCard style={{ gap: 12 }}>
          <Row between>
            <T k="h3" accessibilityRole="header">
              {t('pf.badges')}
            </T>
            <KPill tone="gold" label={t('pf.badgesOf', { n: earned, total: badges.length })} />
          </Row>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {badges.map((b, i) => {
              const on = i === badgeAt;
              return (
                <Pressable
                  key={b.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${b.label}. ${b.locked ? b.status : t('pf.badgeEarned')}`}
                  onPress={() => setPicked(i)}
                  style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 14, borderWidth: 2, borderColor: on ? K.gold : 'transparent', backgroundColor: on ? p.goldBg : 'transparent' }}
                >
                  <ArtIcon name={b.id} size={48} style={b.locked ? { opacity: 0.3 } : undefined} />
                  <T k="tag" center color={b.locked ? p.mute : p.text} numberOfLines={2}>
                    {b.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
          {badge ? (
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: p.halo }}>
              <ArtIcon name={badge.id} size={52} style={badge.locked ? { opacity: 0.45 } : undefined} />
              <Col gap={4} f1>
                <T w="900">{badge.locked ? t('pf.badgeNext', { label: badge.label }) : `${badge.label} ✓`}</T>
                <T k="sm" color={p.sub}>
                  {badge.locked ? t(`pf.badgeTodo.${badge.id}`, { n: badgeLeft, v: badgeHave }) : t(`pf.badgeGot.${badge.id}`)}
                </T>
                <Bar tone="gold" thin value={badge.locked ? (badgeHave / Math.max(1, badgeHave + badgeLeft)) * 100 : 100} />
              </Col>
            </View>
          ) : null}
        </KCard>

        {/* 4. Subject mastery */}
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {mastery.map((m) => (
                <View key={m.name} style={{ width: '48.5%' }}>
                  <KCard tight onPress={() => router.navigate('/learn')} accessibilityLabel={t('pf.masteryA11y', { name: m.name, pct: m.pct, detail: `${m.badge}. ${m.quiz}. ${m.detailLeft}: ${m.detailRight}` })} style={{ alignItems: 'center', gap: 6 }}>
                    <Ring value={m.pct} size="md" color={m.weak ? '#FF4D6D' : m.fill}>
                      {m.subjectId && subjectArt(m.subjectId) ? <ArtIcon name={subjectArt(m.subjectId)!} size={44} /> : <T k="h3">{`${m.pct}%`}</T>}
                    </Ring>
                    <T w="900" center numberOfLines={2}>
                      {m.name}
                    </T>
                    <T k="sm" center color={m.weak ? p.roseInk : p.sub} numberOfLines={1}>
                      {`${m.pct}% · ${m.detailRight}`}
                    </T>
                  </KCard>
                </View>
              ))}
            </View>
          )}
        </Col>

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
