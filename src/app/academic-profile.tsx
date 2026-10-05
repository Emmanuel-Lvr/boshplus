import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { daysUntil, generateStudyPlan, getSpecialization, pathInfo, studentSubjectNames } from '@/academic';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getActiveCourse } from '@/content';
import { MONTH_NAMES } from '@/data/onboarding';
import { subjectProgress } from '@/data/profile';
import { useAcademicProfile, useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors, shadowSm } from '@/theme';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** The next 12 months, as `YYYY-MM-01` targets. */
function upcomingSessions(now = new Date()) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i + 1, 1);
    return { iso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`, label: `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${String(d.getFullYear()).slice(2)}` };
  });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-1.5">
      <Text variant="body-md" className="text-on-surface-variant">
        {label}
      </Text>
      <Text variant="label-lg" numberOfLines={1} className="shrink text-right">
        {value}
      </Text>
    </View>
  );
}

const REASON_LABEL = { weak: 'Weak area', new: 'New', steady: 'Practice' } as const;
const PHASE_LABEL = { foundation: 'Foundation phase', revision: 'Revision phase', sprint: 'Sprint mode' } as const;

/** Profile → Academic Profile: the student's one active path, their plan for it, and the way to change it. */
export default function AcademicProfileScreen() {
  const router = useRouter();
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization);
  const progress = useProgress();
  const best = usePapersStore((s) => s.best);
  const mistakes = useMistakesStore((s) => s.items);

  const daysLeft = profile.examDate ? daysUntil(profile.examDate) : null;
  const sessions = useMemo(() => upcomingSessions(), []);

  // The plan is rebuilt from the profile and progress every time this screen renders.
  const plan = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const { progress: bySubject, weak } = subjectProgress(profile.path, best, mistakes, course, progress.lessonIds, progress.scores);
    return generateStudyPlan({
      academicPath: profile.path,
      subjects: profile.subjects,
      specialization: profile.specialization,
      examDate: profile.examDate,
      dailyGoal: profile.studyGoal,
      progress: bySubject,
      weakSubjects: weak,
    });
  }, [profile, best, mistakes, progress.lessonIds, progress.scores]);

  const subjects = studentSubjectNames(profile);
  const hasPicked = profile.subjects.length > 0;

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title="Academic Profile" />} bottomPad={32}>
      <View className="gap-space-md px-gutter pt-space-md">
        <Surface className="gap-1 rounded-xl bg-surface-container-lowest p-space-md">
          <View className="mb-1 flex-row items-center gap-space-sm">
            <View className="h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed">
              <Icon name={info.icon} size={26} color={colors.primary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
                Current Academic Path
              </Text>
              <Text variant="headline-md" numberOfLines={2}>
                {info.label}
              </Text>
              {specialization ? (
                <Text variant="body-md" className="text-on-surface-variant">
                  {specialization.title}
                </Text>
              ) : null}
            </View>
          </View>
          {profile.year ? <Row label="Year" value={profile.year.replace('-', ' ').toUpperCase()} /> : null}
          <Row label="Exam" value={profile.examDate && daysLeft !== null && daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go` : 'Not set'} />
          <Row label="Daily goal" value={`${plan.dailyQuestions} questions`} />
        </Surface>

        <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
          <View className="flex-row items-center justify-between">
            <Text variant="headline-sm">{hasPicked ? 'Your subjects' : 'Subjects'}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/change-path', params: { mode: 'subjects' } })}>
              <Text variant="label-md" weight="800" className="text-primary">
                Edit
              </Text>
            </Pressable>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {subjects.map((name) => (
              <View key={name} className="rounded-full bg-surface-container px-3 py-1.5">
                <Text variant="label-md">{name}</Text>
              </View>
            ))}
          </View>
          {!hasPicked ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              You have not picked subjects yet, so everything for {info.short} is shown.
            </Text>
          ) : null}
        </Surface>

        <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
          <Text variant="headline-sm">Exam target</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -4 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 4, paddingVertical: 4 }}>
            {[{ iso: '', label: 'No date' }, ...sessions].map((s) => {
              const on = (profile.examDate ?? '') === s.iso;
              return (
                <Pressable
                  key={s.iso || 'none'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => useAcademicStore.getState().setExamDate(s.iso || undefined)}
                  className="h-9 justify-center rounded-full px-3.5"
                  style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container'], boxShadow: on ? `0 3px 0 0 ${colors.primary}` : undefined }}
                >
                  <Text variant="label-md" weight="800" style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
                    {s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Surface>

        <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
          <View className="flex-row items-center justify-between">
            <Text variant="headline-sm">Your {info.short} study plan</Text>
            <View className="rounded-full bg-secondary-container px-2.5 py-0.5">
              <Text variant="label-sm" weight="800" className="text-on-secondary-container">
                {PHASE_LABEL[plan.phase]}
              </Text>
            </View>
          </View>
          <Text variant="body-sm" className="text-on-surface-variant">
            {plan.dailyQuestions} questions a day
            {plan.daysLeft !== null && plan.daysLeft > 0 ? `, ${plan.daysLeft} days to your exam` : ''}. Weak and new subjects get more of the week.
          </Text>
          <View className="gap-1.5 pt-1">
            {plan.week.map((d) => (
              <View key={d.day} className="flex-row items-center gap-3 rounded-lg bg-surface-container-low px-3 py-2" style={{ boxShadow: shadowSm }}>
                <Text variant="label-md" weight="800" className="w-9 text-primary">
                  {d.day}
                </Text>
                <Text variant="body-md" numberOfLines={1} className="flex-1">
                  {d.label}
                </Text>
                {d.subjectId ? (
                  <Text variant="label-sm" className="text-on-surface-variant">
                    {REASON_LABEL[plan.focus.find((f) => f.subjectId === d.subjectId)?.reason ?? 'steady']}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </Surface>

        <TactileButton label="Change Academic Path" labelWeight="800" radius={12} leadingIcon="swap_horiz" tone="soft" onPress={() => router.push('/change-path')} />
      </View>
    </Screen>
  );
}
