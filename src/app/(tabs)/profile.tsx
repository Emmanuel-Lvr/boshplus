import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { MasteryRowView } from '@/components/profile/MasteryRowView';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Group, NavRow } from '@/components/settings/SettingsParts';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { GrowBar, Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { getSpecialization, pathInfo } from '@/academic';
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
import { colors, game } from '@/theme';

/** Tallest bar in the week chart, in points. */
const BAR_MAX = 92;

/** One number of the week: an icon, the value, and what it counts. */
function WeekStat({ icon, color, value, label }: { icon: string; color: string; value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} className="flex-1 gap-0.5 rounded-xl bg-surface-container-low p-2.5">
      <View className="flex-row items-center gap-1">
        <Icon name={icon} size={18} color={color} />
        <Text variant="stats-counter" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
      </View>
      <Text variant="label-sm" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="uppercase text-on-surface-variant" style={{ letterSpacing: 0.6 }}>
        {label}
      </Text>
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
    const course = getActiveCourse(profile.path, profile.subjects);
    const lessonRow = course ? courseMasteryRow(course, progress.lessonIds, progress.scores) : null;
    return [...(lessonRow ? [lessonRow] : []), ...masteryRows(profile.path, bestScores, mistakeItems)];
  }, [profile.path, profile.subjects, bestScores, mistakeItems, progress.lessonIds, progress.scores]);
  const badges = badgeList(progress);

  return (
    <Screen header={<AppHeader streak={streak} level={level} showStats={false} onOpenSettings={() => router.push('/settings')} />} bottomPad={24}>
      <View className="gap-space-md px-gutter pb-space-lg">
        {/* 1. The student: picture, name, level, path and how far to the next level */}
        <Reveal index={0}>
          <Card className="gap-3.5 p-space-md">
            <View className="flex-row items-center gap-3">
              {/* The student's own picture: tapping it opens the picker. */}
              <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={() => setPickingAvatar(true)} hitSlop={6}>
                <StudentAvatar id={avatar} size={56} />
                <View className="absolute bottom-0 right-0 h-5 w-5 items-center justify-center rounded-full bg-primary" style={{ boxShadow: `0 0 0 2px ${colors['surface-container-lowest']}` }}>
                  <Icon name="edit" size={12} color={colors['on-primary']} />
                </View>
              </Pressable>
              <View className="min-w-0 flex-1 gap-0.5">
                <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                  <Text variant="headline-sm" weight="800" numberOfLines={1} className="shrink">
                    {name}
                  </Text>
                  <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-0.5">
                    <Image source={rankArt(level)} contentFit="contain" style={{ width: 16, height: 16 }} accessibilityLabel={`${levelTitle(level).title} rank`} />
                    <Text variant="label-sm" weight="800" className="uppercase text-primary">
                      {`Level ${level}`}
                    </Text>
                  </View>
                </View>
                <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                  {pathLine}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} hitSlop={6} className="rounded-full bg-secondary-container px-2.5 py-1">
                <Text variant="label-sm" weight="900" className="text-on-secondary-container">
                  {premium ? t('profile.premium') : t('profile.freeShort')}
                </Text>
              </Pressable>
            </View>
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="800" className="text-on-surface-variant">
                  {`${totalXp.toLocaleString('en-US')} XP`}
                </Text>
                <Text variant="label-sm" weight="800" className="uppercase text-primary">
                  {t('profile.xpToLevel', { n: Math.max(0, xpForNextLevel - xp).toLocaleString('en-US'), level: level + 1 })}
                </Text>
              </View>
              <ProgressBar value={(xp / xpForNextLevel) * 100} height={12} gradient={[colors['primary-container'], colors.primary, colors.tertiary]} />
            </View>
          </Card>
        </Reveal>

        {/* 2. This week: streak, XP, study time and the XP each day */}
        <Reveal index={1}>
          <Surface elevation="sm" className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center justify-between">
              <Text variant="headline-sm" weight="800" accessibilityRole="header">
                {t('profile.thisWeek')}
              </Text>
              <Pressable accessibilityRole="link" onPress={() => router.push('/study-time')} hitSlop={8} className="flex-row items-center">
                <Text variant="label-md" weight="700" className="text-primary">
                  {t('profile.studyTimeTitle')}
                </Text>
                <Icon name="chevron_right" size={18} color={colors.primary} />
              </Pressable>
            </View>
            <View className="flex-row gap-2">
              <WeekStat icon="local_fire_department" color={game.orange} value={String(streak)} label={t('profile.dayStreak')} />
              <WeekStat icon="bolt" color={colors.secondary} value={weekXp.toLocaleString('en-US')} label={t('profile.xpEarned')} />
              <WeekStat icon="timer" color={colors.primary} value={formatDuration(weekMinutes)} label={t('profile.studied')} />
            </View>
            <View accessible accessibilityLabel={`${t('profile.weekChart')}. ${week.days.filter((d) => !d.future).map((d) => d.tip).join('. ')}`} className="flex-row items-end gap-2" style={{ height: (weekXp > 0 ? BAR_MAX : 28) + 22 }}>
              {week.days.map((d, i) => {
                const empty = d.future || d.xp === 0;
                const height = empty ? 6 : Math.max(10, Math.round((d.pct / 100) * BAR_MAX));
                const color = empty ? colors['surface-container'] : d.today ? colors['primary-container'] : colors['primary-fixed-dim'];
                return (
                  <View key={d.key} className="flex-1 items-center justify-end gap-1.5" style={{ height: '100%' }}>
                    <GrowBar height={height} delay={200 + i * 60} style={{ width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: color }} />
                    <Text variant="label-sm" weight={d.today ? '900' : '700'} style={{ color: d.today ? colors['on-surface'] : colors['on-surface-variant'] }}>
                      {d.key.charAt(0)}
                    </Text>
                  </View>
                );
              })}
            </View>
            {weekXp === 0 ? (
              <Text variant="body-sm" className="-mt-2 text-center text-on-surface-variant">
                {t('profile.weekEmpty')}
              </Text>
            ) : null}
          </Surface>
        </Reveal>

        {/* 3. Subject mastery */}
        <Reveal index={2}>
          <Surface elevation="sm" className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              Subject Mastery
            </Text>
            {mastery.length === 0 ? (
              <View className="flex-row items-center gap-space-sm rounded-lg bg-surface-container-low p-space-sm">
                <Icon name="history_edu" size={24} color={colors.primary} />
                <Text variant="body-sm" className="flex-1 text-on-surface-variant">
                  Finish a lesson quiz or sit a {info.short} practice paper and your subject mastery will show up here.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => router.push('/past-questions')}>
                  <Text variant="label-md" weight="700" className="text-primary">
                    Start
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="gap-space-md">
                {mastery.map((m) => (
                  <MasteryRowView key={m.name} row={m} />
                ))}
              </View>
            )}
          </Surface>
        </Reveal>

        {/* 4. Badges */}
        <Reveal index={3}>
          <Surface elevation="sm" className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              Badges
            </Text>
            <View className="flex-row gap-2 pt-1">
              {badges.map((b) => (
                // Only the tile is dimmed while locked: the name and the progress stay readable (4.5:1).
                <View key={b.label} accessible accessibilityLabel={`${b.label}. ${b.status}`} className="flex-1 items-center gap-1">
                  <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: b.bg, boxShadow: `0 3px 0 0 ${b.edge}`, opacity: b.locked ? 0.75 : 1 }}>
                    <Icon name={b.icon} size={26} color={b.fg} />
                  </View>
                  <Text variant="label-sm" weight="700" className="mt-1 text-center" style={{ lineHeight: 15, color: b.locked ? colors['on-surface-variant'] : colors['on-surface'] }}>
                    {b.label}
                  </Text>
                  <Text variant="label-sm" weight="900" style={{ fontSize: 12, color: b.statusColor }}>
                    {b.status}
                  </Text>
                </View>
              ))}
            </View>
          </Surface>
        </Reveal>

        {/* 5. Everything else, in one list */}
        <View className="gap-2">
          <Reveal index={4}>
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              {t('profile.more')}
            </Text>
          </Reveal>
          <Group index={5}>
            <NavRow icon={info.icon} title={t('profile.tileAcademic')} detail={pathLine} onPress={() => router.push('/academic-profile')} />
            <NavRow
              icon="forum"
              tone="tertiary"
              title={t('profile.communityTitle')}
              detail={t('profile.communityBody')}
              badge={news.total > 0 ? t('forum.newBadge', { n: news.total }) : undefined}
              badgeTone="primary"
              onPress={() => router.push('/community')}
            />
            <NavRow icon="calculate" tone="secondary" title={t('profile.toolsTitle')} detail={t('profile.toolsBody')} onPress={() => router.push('/study-tools')} />
            <NavRow icon="event_note" tone="tertiary" title={t('profile.studyPlanTitle')} detail={profile.examDate ? undefined : t('profile.planSet')} onPress={() => router.push('/study-plan')} />
          </Group>
        </View>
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
