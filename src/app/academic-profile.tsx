import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { daysUntil, generateStudyPlan, getSpecialization, pathInfo, studentSubjectNames } from '@/academic';
import { ActionRow, Block, Group, InfoRow, NavRow, SettingsPage } from '@/components/settings/SettingsParts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { getActiveCourse } from '@/content';
import { upcomingSessions } from '@/data/onboarding';
import { subjectProgress } from '@/data/profile';
import { useT } from '@/i18n';
import { useAcademicProfile, useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors } from '@/theme';

const PHASE_LABEL = { foundation: 'Foundation phase', revision: 'Revision phase', sprint: 'Sprint mode' } as const;

/** Academic Profile: the student's one exam path, their subjects and exam date, and the way into the study plan and to a different path. */
export default function AcademicProfileScreen() {
  const router = useRouter();
  const t = useT();
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const specialization = getSpecialization(profile.path, profile.specialization);
  const progress = useProgress();
  const best = usePapersStore((s) => s.best);
  const mistakes = useMistakesStore((s) => s.items);

  const daysLeft = profile.examDate ? daysUntil(profile.examDate) : null;
  const sessions = useMemo(() => upcomingSessions(profile.path, profile.examDate), [profile.path, profile.examDate]);

  // The pace and phase come from the same rules as the study plan, rebuilt from the profile and progress each time.
  const plan = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const { progress: bySubject, weak } = subjectProgress(profile.path, best, mistakes, course, progress.lessonIds, progress.scores);
    return generateStudyPlan({ academicPath: profile.path, subjects: profile.subjects, specialization: profile.specialization, examDate: profile.examDate, dailyGoal: profile.studyGoal, progress: bySubject, weakSubjects: weak });
  }, [profile, best, mistakes, progress.lessonIds, progress.scores]);

  const subjects = studentSubjectNames(profile);
  const hasPicked = profile.subjects.length > 0;
  const examText = profile.examDate && daysLeft !== null && daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go` : 'Not set';

  return (
    <SettingsPage title="Academic Profile">
      <Reveal index={0} className="flex-row items-center gap-3 rounded-2xl bg-primary-fixed p-4">
        <View className="h-12 w-12 items-center justify-center rounded-xl bg-surface-container-lowest">
          <Icon name={info.icon} size={26} color={colors.primary} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary">
            Current academic path
          </Text>
          <Text variant="headline-sm" numberOfLines={2}>
            {info.label}
          </Text>
          {specialization ? (
            <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {specialization.title}
            </Text>
          ) : null}
        </View>
      </Reveal>

      <Group label="Your exam" note="The study plan says what to study each day until your exam." index={1}>
        {profile.year ? <InfoRow title="Year" value={profile.year.replace('-', ' ').toUpperCase()} /> : null}
        <InfoRow title="Exam" value={examText} />
        <InfoRow title="Daily goal" value={`${plan.dailyQuestions} questions`} />
        <NavRow icon="event_note" tone="secondary" title={t('plan.title')} value={PHASE_LABEL[plan.phase]} onPress={() => router.push('/study-plan' as never)} />
      </Group>

      <Group label="Exam date" note="Pick the session you are aiming for. Your study plan is built around it." index={2}>
        <Block>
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
                  style={{ backgroundColor: on ? colors.primary : colors['surface-container-high'] }}
                >
                  <Text variant="label-md" weight="800" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                    {s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Block>
      </Group>

      <Group label={hasPicked ? 'Your subjects' : 'Subjects'} note={hasPicked ? undefined : `You have not picked subjects yet, so everything for ${info.short} is shown.`} index={3}>
        <Block>
          <View className="flex-row flex-wrap gap-2">
            {subjects.map((name) => (
              <View key={name} className="rounded-full bg-surface-container px-3 py-1.5">
                <Text variant="label-md">{name}</Text>
              </View>
            ))}
          </View>
        </Block>
        <NavRow icon="edit" tone="primary" title="Edit subjects" onPress={() => router.push({ pathname: '/change-path', params: { mode: 'subjects' } })} />
      </Group>

      <Group index={4} note="Switching replaces everything in the app with the new path.">
        <ActionRow icon="swap_horiz" title="Change academic path" onPress={() => router.push('/change-path')} />
      </Group>
    </SettingsPage>
  );
}
