import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getSpecialization, pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import { levelTitle } from '@/data/home';
import { rankArt } from '@/ranks';
import { badgeList, courseMasteryRow, masteryRows, statTiles, streakLine, weekActivity } from '@/data/profile';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { MasteryRowView } from '@/components/profile/MasteryRowView';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useActivity } from '@/community/activity';
import { GrowBar, PressScale, Pulse, Reveal } from '@/components/ui/motion';
import { usePremium } from '@/premium/store';
import { useProgress, useUserStore, type Progress } from '@/store/user';
import { colors } from '@/theme';

const CHART_MAX = 112;

function HatchedBar({ height }: { height: number }) {
  return (
    <View style={{ width: '100%', height, borderTopLeftRadius: 8, borderTopRightRadius: 8, overflow: 'hidden', opacity: 0.6, backgroundColor: colors['surface-container-low'] }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="hatch" width={11.3} height={11.3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Path d="M 0 0 L 0 11.3" stroke="rgba(117,118,136,0.2)" strokeWidth={4} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hatch)" />
      </Svg>
    </View>
  );
}

function WeeklyChart({ progress }: { progress: Progress }) {
  const week = useMemo(() => weekActivity(progress.daily), [progress.daily]);
  const [picked, setTip] = useState<string | null>(null);
  const tip = picked ?? week.initialTip;
  return (
    <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-center justify-between">
        <View>
          <Text variant="headline-sm">Weekly Study Activity</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            XP earned over the last 7 days
          </Text>
        </View>
        <View className="rounded-md bg-surface-container px-2 py-1">
          <Text variant="stats-counter" className="text-primary" style={{ fontSize: 12, lineHeight: 16 }}>
            {week.total}
          </Text>
        </View>
      </View>
      <View className="self-center rounded-full bg-inverse-surface px-3 py-1" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
        <Text variant="label-sm" className="text-inverse-on-surface">
          {tip}
        </Text>
      </View>
      <View className="flex-row items-end gap-2 pt-2" style={{ height: 160 }}>
        {week.days.map((d, i) => {
          const h = (d.pct / 100) * CHART_MAX;
          return (
            <Pressable key={d.key} accessibilityRole="button" accessibilityLabel={d.tip} onPress={() => setTip(d.tip)} className="flex-1 items-center justify-end gap-2" style={{ height: '100%' }}>
              {d.today ? (
                <View
                  className="w-full items-center rounded-t-lg bg-primary-container pt-1"
                  style={{ height: h, boxShadow: '0 0 12px rgba(61,90,254,0.45)' }}
                >
                  <Pulse>
                    <View className="h-1.5 w-1.5 rounded-full bg-secondary-container" />
                  </Pulse>
                </View>
              ) : d.future ? (
                <HatchedBar height={h} />
              ) : (
                <GrowBar height={h} delay={200 + i * 70} style={{ width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: colors['surface-container-high'] }} />
              )}
              <Text
                variant="label-sm"
                weight={d.today ? '900' : undefined}
                style={{ color: d.today ? colors['primary-container'] : d.future ? colors.outline : colors['on-surface-variant'] }}
              >
                {d.key}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Surface>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const avatar = useUserStore((s) => s.avatar);
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const premium = usePremium();
  const news = useActivity();
  const { name, streak, level, xp, xpForNextLevel, totalXp } = progress;
  const levelPct = (xp / xpForNextLevel) * 100;
  const bestScores = usePapersStore((st) => st.best);
  const mistakeItems = useMistakesStore((st) => st.items);
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization);
  const stats = statTiles(progress, profile.path);
  const mastery = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const lessonRow = course ? courseMasteryRow(course, progress.lessonIds, progress.scores) : null;
    return [...(lessonRow ? [lessonRow] : []), ...masteryRows(profile.path, bestScores, mistakeItems)];
  }, [profile.path, profile.subjects, bestScores, mistakeItems, progress.lessonIds, progress.scores]);
  const badges = badgeList(progress);

  return (
    <Screen header={<AppHeader streak={streak} level={level} onOpenSettings={() => router.push('/settings')} />} bottomPad={24}>
      <View className="gap-space-md px-gutter pb-space-lg">
        {/* Profile card */}
        <Reveal index={0}>
        <Surface className="gap-space-sm overflow-hidden rounded-xl bg-surface-container-lowest p-space-md">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-space-sm">
              {/* The student's own picture: tapping it opens the picker. */}
              <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.change')} onPress={() => setPickingAvatar(true)} hitSlop={6}>
                <StudentAvatar id={avatar} size={52} />
                <View
                  className="absolute bottom-0 right-0 h-5 w-5 items-center justify-center rounded-full bg-primary"
                  style={{ boxShadow: `0 0 0 2px ${colors['surface-container-lowest']}` }}
                >
                  <Icon name="edit" size={12} color={colors['on-primary']} />
                </View>
              </Pressable>
              <View>
                <View className="flex-row items-center gap-1.5">
                  <Text variant="headline-sm">{name}</Text>
                  <Image source={rankArt(level)} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityLabel={`${levelTitle(level).title} rank`} />
                  <View className="rounded-full bg-surface-container px-2 py-0.5">
                    <Text variant="label-sm" weight="700" className="text-primary">
                      Lv {level}
                    </Text>
                  </View>
                </View>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {totalXp.toLocaleString('en-US')} Total XP
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/premium')}
              className="rounded-full bg-secondary-container px-2.5 py-1"
              style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
            >
              <Text variant="label-sm" weight="900" className="tracking-wide text-on-secondary-container">
                {premium ? t('profile.premium') : t('profile.freePlan')}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row items-center justify-between rounded-lg bg-surface-container-low px-3 py-2">
            <View className="flex-1 flex-row items-center gap-2">
              {progress.streak === 0 ? (
                <Image source={images.sleepy} contentFit="contain" style={{ width: 44, height: 42, marginVertical: -6 }} accessibilityLabel="Ollie is sleepy" />
              ) : (
                <View className="h-7 w-7 items-center justify-center rounded-full bg-secondary/15">
                  <Icon name="local_fire_department" size={18} color={colors.secondary} />
                </View>
              )}
              <Text variant="label-md" weight="700" className="flex-1">
                {streakLine(progress)}
              </Text>
            </View>
            {progress.activeToday ? <Icon name="check_circle" size={18} color={colors.secondary} /> : null}
          </View>

          <View className="gap-1.5 pt-1">
            <View className="flex-row items-center justify-between">
              <Text variant="label-sm" className="text-on-surface-variant">
                {xp.toLocaleString('en-US')} / {xpForNextLevel.toLocaleString('en-US')} XP
              </Text>
              <Text variant="label-sm" weight="700" className="text-primary">
                {xpForNextLevel - xp} XP to Level {level + 1}
              </Text>
            </View>
            <ProgressBar value={levelPct} height={12} gloss />
          </View>
        </Surface>
        </Reveal>

        {/* Academic profile: the one place the student's path is shown and changed */}
        <Reveal index={1}>
        <PressScale accessibilityRole="button" accessibilityLabel="Open academic profile" onPress={() => router.push('/academic-profile')} scaleTo={0.98}>
          <Surface className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed">
              <Icon name={info.icon} size={24} color={colors.primary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
                Academic Profile
              </Text>
              <Text variant="headline-sm" numberOfLines={1}>
                {info.label}
              </Text>
              {specialization ? (
                <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                  {specialization.title}
                </Text>
              ) : null}
            </View>
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Surface>
        </PressScale>
        </Reveal>

        <Reveal index={2}>
        <PressScale accessibilityRole="button" accessibilityLabel="Open community" onPress={() => router.push('/community')} scaleTo={0.98}>
          <Surface className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-tertiary-fixed">
              <Icon name="forum" size={24} color={colors.tertiary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm">{t('profile.communityTitle')}</Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('profile.communityBody')}
              </Text>
            </View>
            {news.total > 0 ? (
              <View accessibilityLabel={t(news.total === 1 ? 'forum.newOne' : 'forum.newMany', { n: news.total })} className="rounded-full bg-primary px-2 py-0.5">
                <Text variant="label-sm" className="text-on-primary">
                  {t('forum.newBadge', { n: news.total })}
                </Text>
              </View>
            ) : null}
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Surface>
        </PressScale>
        </Reveal>

        {/* Study Tools: calculator, periodic table, converter, formulas, graphs and the chemistry toolkit */}
        <Reveal index={3}>
        <PressScale accessibilityRole="button" accessibilityLabel={`${t('profile.toolsTitle')}. ${t('profile.toolsBody')}`} onPress={() => router.push('/study-tools')} scaleTo={0.98}>
          <Surface className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-secondary-fixed">
              <Icon name="calculate" size={24} color={colors.secondary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm">{t('profile.toolsTitle')}</Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('profile.toolsBody')}
              </Text>
            </View>
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Surface>
        </PressScale>
        </Reveal>

        {/* Study time: heat map, calendar and weekly goal */}
        <Reveal index={4}>
        <PressScale accessibilityRole="button" accessibilityLabel={`${t('profile.studyTimeTitle')}. ${t('profile.studyTimeBody')}`} onPress={() => router.push('/study-time')} scaleTo={0.98}>
          <Surface className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed">
              <Icon name="timer" size={24} color={colors.primary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm">{t('profile.studyTimeTitle')}</Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('profile.studyTimeBody')}
              </Text>
            </View>
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Surface>
        </PressScale>
        </Reveal>

        <Reveal index={5}>
          <WeeklyChart progress={progress} />
        </Reveal>

        {/* Stats grid */}
        <Reveal index={6} className="flex-row flex-wrap gap-space-sm">
          {stats.map((s) => (
            <View key={s.label} style={{ width: '48.5%' }}>
              <Surface className="justify-between rounded-xl bg-surface-container-lowest p-space-md" style={{ minHeight: 138 }}>
                <View className="mb-2 h-9 w-9 items-center justify-center rounded-lg bg-surface-container">
                  <Icon name={s.icon} size={20} color={s.color} />
                </View>
                <View>
                  <Text variant="display-hero" weight="900" style={{ fontSize: 28, lineHeight: 32, letterSpacing: 0 }}>
                    {s.value}
                  </Text>
                  <Text variant="label-md" className="mt-0.5">
                    {s.label}
                  </Text>
                  <Text variant="label-sm" weight="700" className="mt-1" style={{ color: s.subColor, letterSpacing: 0 }}>
                    {s.sub}
                  </Text>
                </View>
              </Surface>
            </View>
          ))}
        </Reveal>

        {/* Subject mastery */}
        <Reveal index={7}>
        <Surface className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
          <View>
            <Text variant="headline-sm">Subject Mastery & Performance</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              Your best lesson quiz and practice-paper scores
            </Text>
          </View>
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
          ) : null}
          <View className="gap-space-md">
            {mastery.map((m) => (
              <MasteryRowView key={m.name} row={m} />
            ))}
          </View>
        </Surface>
        </Reveal>

        {/* Badges */}
        <Reveal index={8}>
        <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
          <Text variant="headline-sm">Badges</Text>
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

        <View className="pt-1">
          <TactileButton
            label="Generate AI Study Plan"
            bgColor={colors['tertiary-container']}
            edgeColor={colors.tertiary}
            radius={12}
            labelWeight="800"
            leadingIcon="neurology"
            trailingIcon="arrow_forward"
            onPress={() => router.push('/academic-profile')}
          />
        </View>

        {/* Account, language, AI & privacy, voice and the legal pages live on their own screen. */}
        <Pressable accessibilityRole="button" accessibilityLabel={t('settings.open')} onPress={() => router.push('/settings')}>
          <Surface className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-surface-container">
              <Icon name="settings" size={24} color={colors['on-surface-variant']} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm">{t('settings.open')}</Text>
              <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                {t('settings.openHelp')}
              </Text>
            </View>
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Surface>
        </Pressable>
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
