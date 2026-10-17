import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { getSpecialization, pathInfo } from '@/academic';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { LevelRing } from '@/components/profile/LevelRing';
import { MasteryRowView } from '@/components/profile/MasteryRowView';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Group, NavRow } from '@/components/settings/SettingsParts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { useActivity } from '@/community/activity';
import { getActiveCourse } from '@/content';
import { examDaysLeft, levelTitle } from '@/data/home';
import { badgeList, courseMasteryRow, masteryRows, statTiles } from '@/data/profile';
import { useT } from '@/i18n';
import { dayKey } from '@/lib/progress';
import { formatDuration, weekMinutes } from '@/lib/study-time';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress, useUserStore } from '@/store/user';
import { colors } from '@/theme';

const CARD_BG = ['#1c1b4b', '#2b2478', '#15143a'] as const;
const ON_CARD = '#ffffff';
const ON_CARD_SOFT = 'rgba(255,255,255,0.72)';

/** One line of the identity card: a small coloured icon and a sentence. */
function Fact({ icon, color, text }: { icon: string; color: string; text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon name={icon} size={16} color={color} />
      <Text variant="label-md" weight="700" numberOfLines={1} className="shrink" style={{ color: ON_CARD_SOFT }}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Profile, after the reference: one dark identity card (picture, name, a line about where the student is, a ring to the next
 * level and three facts), a row of badges, four big number cards, the student's subjects, and a short list of places to go.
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
  const badges = badgeList(progress);
  const rank = levelTitle(level);
  const examDays = examDaysLeft(profile.examDate);
  const weekStudy = weekMinutes(dayKey(), minutesByDay(days));
  const mastery = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const lessonRow = course ? courseMasteryRow(course, progress.lessonIds, progress.scores) : null;
    return [...(lessonRow ? [lessonRow] : []), ...masteryRows(profile.path, bestScores, mistakeItems)];
  }, [profile.path, profile.subjects, bestScores, mistakeItems, progress.lessonIds, progress.scores]);

  return (
    <Screen header={<AppHeader streak={streak} level={level} onOpenSettings={() => router.push('/settings')} />} bottomPad={24}>
      <View className="gap-space-md px-gutter pb-space-lg">
        {/* Identity */}
        <Reveal index={0}>
          <View style={{ borderRadius: 28, overflow: 'hidden', boxShadow: '0 10px 24px rgba(28,27,75,0.28)' }}>
            <LinearGradient colors={CARD_BG} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, gap: 18 }}>
              <View className="flex-row items-center gap-3.5">
                <StudentAvatar id={avatar} size={68} ring />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="headline-md" weight="800" numberOfLines={1} style={{ color: ON_CARD }}>
                    {name}
                  </Text>
                  <Text variant="body-sm" numberOfLines={2} style={{ color: ON_CARD_SOFT }}>
                    {specialization ? `${rank.title} · ${info.short} · ${specialization.title}` : `${rank.title} · ${info.label}`}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('avatar.change')}
                  onPress={() => setPickingAvatar(true)}
                  hitSlop={8}
                  className="h-9 w-9 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'rgba(255,255,255,0.14)', alignSelf: 'flex-start' }}
                >
                  <Icon name="edit" size={18} color={ON_CARD} />
                </Pressable>
              </View>
              <View className="flex-row items-center gap-4">
                <LevelRing percent={(xp / xpForNextLevel) * 100} level={level} />
                <View className="min-w-0 flex-1 gap-1.5">
                  <Fact icon="local_fire_department" color="#FF9F43" text={streak > 0 ? `${streak}-day streak` : 'No streak yet'} />
                  <Fact icon="bolt" color="#FFD166" text={`${totalXp.toLocaleString('en-US')} XP · ${Math.max(0, xpForNextLevel - xp)} to Level ${level + 1}`} />
                  <Fact icon="timer" color="#7DD3FC" text={t('profile.weekTime', { time: formatDuration(weekStudy) })} />
                </View>
              </View>
            </LinearGradient>
          </View>
        </Reveal>

        {/* Badges */}
        <Reveal index={1}>
          <View className="flex-row justify-between">
            {badges.map((b) => (
              <View key={b.label} accessible accessibilityLabel={`${b.label}. ${b.locked ? b.status : 'Earned'}`} className="items-center gap-1" style={{ flex: 1 }}>
                <View
                  className="h-14 w-14 items-center justify-center rounded-full"
                  style={{ backgroundColor: b.locked ? colors['surface-container'] : b.bg, borderWidth: 2, borderColor: b.locked ? 'transparent' : b.edge, opacity: b.locked ? 0.8 : 1 }}
                >
                  <Icon name={b.icon} size={24} color={b.fg} />
                </View>
                <Text variant="label-sm" weight="800" numberOfLines={1} className="text-center" style={{ color: b.locked ? colors['on-surface-variant'] : colors['on-surface'] }}>
                  {b.label}
                </Text>
                <Text variant="label-sm" weight="700" style={{ fontSize: 10, color: b.locked ? colors.outline : b.statusColor }}>
                  {b.locked ? b.status : 'Earned'}
                </Text>
              </View>
            ))}
          </View>
        </Reveal>

        {/* Numbers */}
        <Reveal index={2} className="flex-row flex-wrap gap-space-sm">
          {stats.map((s) => (
            <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={{ width: '48.5%' }}>
              <Surface className="items-center gap-2 rounded-3xl bg-surface-container-lowest px-3 py-5" elevation="sm">
                <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: `${s.color}22` }}>
                  <Icon name={s.icon} size={24} color={s.color} />
                </View>
                <Text variant="display-hero" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 28, lineHeight: 34, letterSpacing: 0 }}>
                  {s.value}
                </Text>
                <Text variant="label-md" className="text-on-surface-variant">
                  {s.label}
                </Text>
              </Surface>
            </View>
          ))}
        </Reveal>

        {/* Subjects */}
        <Reveal index={3}>
          <Surface className="gap-space-md rounded-3xl bg-surface-container-lowest p-space-md" elevation="sm">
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

        {/* Places to go */}
        <Group index={4}>
          <NavRow icon={info.icon} tone="primary" title={t('profile.tileAcademic')} value={info.short} onPress={() => router.push('/academic-profile')} />
          <NavRow
            icon="event_note"
            tone="secondary"
            title={t('plan.title')}
            value={examDays !== null ? t('profile.planDays', { n: examDays }) : t('profile.planSet')}
            onPress={() => router.push((examDays !== null ? '/study-plan' : '/academic-profile') as never)}
          />
          <NavRow icon="timer" tone="primary" title={t('profile.studyTimeTitle')} onPress={() => router.push('/study-time' as never)} />
          <NavRow icon="forum" tone="tertiary" title={t('profile.communityTitle')} badge={news.total > 0 ? t('forum.newBadge', { n: news.total }) : undefined} onPress={() => router.push('/community')} />
          <NavRow icon="calculate" tone="secondary" title={t('profile.toolsTitle')} onPress={() => router.push('/study-tools')} />
          <NavRow icon="workspace_premium" tone="secondary" title={t('profile.premium')} value={premium ? undefined : t('profile.freeShort')} onPress={() => router.push('/premium')} />
          <NavRow icon="settings" tone="neutral" title={t('settings.open')} onPress={() => router.push('/settings')} />
        </Group>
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
