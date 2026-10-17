import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { getSpecialization, pathInfo } from '@/academic';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { MasteryRowView } from '@/components/profile/MasteryRowView';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { GrowBar, PressScale, Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { useActivity } from '@/community/activity';
import { getActiveCourse } from '@/content';
import { examDaysLeft, levelTitle } from '@/data/home';
import { badgeList, courseMasteryRow, masteryRows, statTiles, weekActivity } from '@/data/profile';
import { useT } from '@/i18n';
import { dayKey } from '@/lib/progress';
import { formatDuration, weekMinutes } from '@/lib/study-time';
import { usePremium } from '@/premium/store';
import { rankArt } from '@/ranks';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress, useUserStore, type Progress } from '@/store/user';
import { colors } from '@/theme';

const CHART_MAX = 84;

/** The last seven days of XP, small: today in the brand colour, the days still to come as thin stubs, a tap on a bar says its number. */
function WeeklyChart({ progress }: { progress: Progress }) {
  const week = useMemo(() => weekActivity(progress.daily), [progress.daily]);
  const [picked, setTip] = useState<string | null>(null);
  return (
    <Surface className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" elevation="sm">
      <View className="flex-row items-center justify-between">
        <Text variant="label-lg" weight="800">
          This week
        </Text>
        <Text variant="label-md" weight="800" className="text-primary">
          {week.total}
        </Text>
      </View>
      <View className="flex-row items-end gap-2" style={{ height: CHART_MAX + 22 }}>
        {week.days.map((d, i) => {
          const h = d.future ? 4 : Math.max(6, (d.pct / 100) * CHART_MAX);
          return (
            <Pressable key={d.key} accessibilityRole="button" accessibilityLabel={d.tip} onPress={() => setTip(d.tip)} className="flex-1 items-center justify-end gap-1.5" style={{ height: '100%' }}>
              {d.today ? (
                <View className="w-full rounded-t-lg bg-primary-container" style={{ height: h }} />
              ) : d.future ? (
                <View className="w-full rounded-t-lg bg-surface-container" style={{ height: h }} />
              ) : (
                <GrowBar height={h} delay={150 + i * 60} style={{ width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: colors['surface-container-high'] }} />
              )}
              <Text variant="label-sm" weight={d.today ? '900' : undefined} style={{ color: d.today ? colors['primary-container'] : colors['on-surface-variant'] }}>
                {d.key}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="label-sm" className="text-center text-on-surface-variant">
        {picked ?? week.initialTip}
      </Text>
    </Surface>
  );
}

/** One shortcut: an icon, a name, one line of state, and an optional badge. Two of these side by side, three rows of them. */
function Tile({ icon, tint, ink, title, detail, badge, label, onPress }: { icon: string; tint: string; ink: string; title: string; detail: string; badge?: string; label?: string; onPress: () => void }) {
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={label ?? `${title}. ${detail}`} onPress={onPress} scaleTo={0.97} style={{ width: '48.5%' }}>
      <Surface className="min-h-[76px] flex-row items-center gap-2.5 rounded-2xl bg-surface-container-lowest p-3" elevation="sm">
        <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: tint }}>
          <Icon name={icon} size={22} color={ink} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="800" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="label-sm" numberOfLines={2} className="text-on-surface-variant">
            {detail}
          </Text>
        </View>
        {badge ? (
          <View className="absolute right-2 top-2 rounded-full bg-primary px-1.5 py-0.5">
            <Text variant="label-sm" weight="800" className="text-on-primary" style={{ fontSize: 10, lineHeight: 12 }}>
              {badge}
            </Text>
          </View>
        ) : null}
      </Surface>
    </PressScale>
  );
}

/**
 * Profile: who the student is (picture, name, level and the way to the next one), the numbers behind it, the shortcuts the
 * student uses (exam path, study plan, study time, community, tools, settings), the week, the subjects and the badges. What
 * used to be five big link cards and a "Generate AI Study Plan" button that only opened the Academic Profile is now the
 * shortcut grid; the streak line repeated the header's streak and is gone.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const avatar = useUserStore((s) => s.avatar);
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const premium = usePremium();
  const news = useActivity();
  const days = useStudyLog((s) => s.days);
  const { name, streak, level, xp, xpForNextLevel, totalXp } = progress;
  const bestScores = usePapersStore((st) => st.best);
  const mistakeItems = useMistakesStore((st) => st.items);
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization);
  const stats = statTiles(progress, profile.path);
  const examDays = examDaysLeft(profile.examDate);
  const rank = levelTitle(level);
  const toNext = Math.max(0, xpForNextLevel - xp);
  const weekStudy = weekMinutes(dayKey(), minutesByDay(days));
  const mastery = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const lessonRow = course ? courseMasteryRow(course, progress.lessonIds, progress.scores) : null;
    return [...(lessonRow ? [lessonRow] : []), ...masteryRows(profile.path, bestScores, mistakeItems)];
  }, [profile.path, profile.subjects, bestScores, mistakeItems, progress.lessonIds, progress.scores]);
  const badges = badgeList(progress);

  return (
    <Screen header={<AppHeader streak={streak} level={level} onOpenSettings={() => router.push('/settings')} />} bottomPad={24}>
      <View className="gap-space-md px-gutter pb-space-lg">
        {/* Who you are */}
        <Reveal index={0}>
          <Surface className="gap-space-md rounded-2xl bg-surface-container-lowest p-space-md" elevation="sm">
            <View className="flex-row items-center gap-space-sm">
              {/* The student's own picture: tapping it opens the picker. */}
              <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={() => setPickingAvatar(true)} hitSlop={6}>
                <StudentAvatar id={avatar} size={64} />
                <View className="absolute bottom-0 right-0 h-6 w-6 items-center justify-center rounded-full bg-primary" style={{ boxShadow: `0 0 0 2px ${colors['surface-container-lowest']}` }}>
                  <Icon name="edit" size={13} color={colors['on-primary']} />
                </View>
              </Pressable>
              <View className="min-w-0 flex-1 gap-0.5">
                <View className="flex-row items-center gap-1.5">
                  <Text variant="headline-sm" numberOfLines={1} className="shrink">
                    {name}
                  </Text>
                  <Image source={rankArt(level)} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityLabel={`${rank.title} rank`} />
                </View>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {`Level ${level} · ${rank.title} · ${totalXp.toLocaleString('en-US')} XP`}
                </Text>
                <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
                  {specialization ? `${info.short} · ${specialization.title}` : info.label}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} className="rounded-full bg-secondary-container px-2.5 py-1">
                <Text variant="label-sm" weight="900" className="tracking-wide text-on-secondary-container">
                  {premium ? t('profile.premium') : t('profile.freePlan')}
                </Text>
              </Pressable>
            </View>
            <View className="gap-1.5">
              <ProgressBar value={(xp / xpForNextLevel) * 100} height={10} gloss />
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" className="text-on-surface-variant">
                  {`${xp.toLocaleString('en-US')} / ${xpForNextLevel.toLocaleString('en-US')} XP`}
                </Text>
                <Text variant="label-sm" weight="700" className="text-primary">
                  {`${toNext} XP to Level ${level + 1}`}
                </Text>
              </View>
            </View>
          </Surface>
        </Reveal>

        {/* The numbers */}
        <Reveal index={1} className="flex-row flex-wrap gap-space-sm">
          {stats.map((s) => (
            <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}. ${s.sub}`} style={{ width: '48.5%' }}>
              <Surface className="flex-row items-center gap-2.5 rounded-2xl bg-surface-container-lowest p-3" elevation="sm">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container">
                  <Icon name={s.icon} size={22} color={s.color} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="label-lg" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {s.value}
                  </Text>
                  <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
                    {s.label}
                  </Text>
                </View>
              </Surface>
            </View>
          ))}
        </Reveal>

        {/* Shortcuts */}
        <Reveal index={2} className="flex-row flex-wrap gap-space-sm">
          <Tile icon={info.icon} tint={colors['primary-fixed']} ink={colors.primary} title={t('profile.tileAcademic')} detail={info.short} onPress={() => router.push('/academic-profile')} />
          <Tile
            icon="event_note"
            tint={colors['secondary-fixed']}
            ink={colors.secondary}
            title={t('plan.title')}
            detail={examDays !== null ? t('profile.planDays', { n: examDays }) : t('profile.planSet')}
            onPress={() => router.push((examDays !== null ? '/study-plan' : '/academic-profile') as never)}
          />
          <Tile icon="timer" tint={colors['primary-fixed']} ink={colors.primary} title={t('profile.studyTimeTitle')} detail={t('profile.weekTime', { time: formatDuration(weekStudy) })} onPress={() => router.push('/study-time' as never)} />
          <Tile
            icon="forum"
            tint={colors['tertiary-fixed']}
            ink={colors.tertiary}
            title={t('profile.communityTitle')}
            detail={t('profile.communityShort')}
            badge={news.total > 0 ? t('forum.newBadge', { n: news.total }) : undefined}
            label={`${t('profile.communityTitle')}. ${news.total > 0 ? t(news.total === 1 ? 'forum.newOne' : 'forum.newMany', { n: news.total }) : t('profile.communityShort')}`}
            onPress={() => router.push('/community')}
          />
          <Tile icon="calculate" tint={colors['secondary-fixed']} ink={colors.secondary} title={t('profile.toolsTitle')} detail={t('profile.toolsShort')} onPress={() => router.push('/study-tools')} />
          <Tile icon="settings" tint={colors['surface-container-high']} ink={colors['on-surface-variant']} title={t('settings.open')} detail={t('profile.settingsShort')} onPress={() => router.push('/settings')} />
        </Reveal>

        <Reveal index={3}>
          <WeeklyChart progress={progress} />
        </Reveal>

        {/* Subjects */}
        <Reveal index={4}>
          <Surface className="gap-space-md rounded-2xl bg-surface-container-lowest p-space-md" elevation="sm">
            <View>
              <Text variant="label-lg" weight="800">
                Subjects
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                Your best lesson quiz and practice-paper scores
              </Text>
            </View>
            {mastery.length === 0 ? (
              <View className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-low p-space-sm">
                <Icon name="history_edu" size={24} color={colors.primary} />
                <Text variant="body-sm" className="flex-1 text-on-surface-variant">
                  Finish a lesson quiz or sit a {info.short} practice paper and your subjects will show up here.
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

        {/* Badges */}
        <Reveal index={5}>
          <Surface className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" elevation="sm">
            <Text variant="label-lg" weight="800">
              Badges
            </Text>
            <View className="flex-row gap-2 pt-1">
              {badges.map((b) => (
                <View key={b.label} className="flex-1 items-center gap-1" style={{ opacity: b.locked ? 0.75 : 1 }}>
                  <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: b.bg, boxShadow: `0 3px 0 0 ${b.edge}` }}>
                    <Icon name={b.icon} size={26} color={b.fg} />
                  </View>
                  <Text variant="label-sm" weight="700" className="mt-1 text-center" style={{ lineHeight: 14, color: b.locked ? colors.outline : colors['on-surface'] }}>
                    {b.label}
                  </Text>
                  <Text variant="label-sm" weight="900" style={{ fontSize: 10, color: b.statusColor }}>
                    {b.status}
                  </Text>
                </View>
              ))}
            </View>
          </Surface>
        </Reveal>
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
