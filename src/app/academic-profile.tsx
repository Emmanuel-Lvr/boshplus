import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { daysUntil, generateStudyPlan, getSpecialization, getSubject, getSubjectsForAcademicPath, pathInfo, subjectTheme } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { SettingsPage } from '@/components/settings/SettingsParts';
import { Btn, Chip, Col, Hero, Ico, K, KCard, KPill, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { getActiveCourse } from '@/content';
import { upcomingSessions } from '@/data/onboarding';
import { subjectProgress } from '@/data/profile';
import { useT } from '@/i18n';
import { useAcademicProfile, useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';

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
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    const { progress: bySubject, weak } = subjectProgress(profile.path, best, mistakes, course, progress.lessonIds, progress.scores);
    return generateStudyPlan({ academicPath: profile.path, subjects: profile.subjects, specialization: profile.specialization, examDate: profile.examDate, dailyGoal: profile.studyGoal, progress: bySubject, weakSubjects: weak });
  }, [profile, best, mistakes, progress.lessonIds, progress.scores]);

  const p = kp();
  const subjectList = (profile.subjects.length ? profile.subjects.map((id) => getSubject(id)) : getSubjectsForAcademicPath(profile.path, profile.specialization)).filter((x): x is NonNullable<ReturnType<typeof getSubject>> => !!x);
  const hasPicked = profile.subjects.length > 0;
  const hasDate = !!profile.examDate && daysLeft !== null && daysLeft > 0;
  const lines = [profile.year ? profile.year.replace('-', ' ').toUpperCase() : null, specialization?.title ?? null, `${subjectList.length} ${subjectList.length === 1 ? 'subject' : 'subjects'}`].filter(Boolean).join(' · ');
  const editSubjects = () => router.push({ pathname: '/change-path', params: { mode: 'subjects' } });

  return (
    <SettingsPage title="Academic Profile">
      <Rise>
        <Hero>
          <Row gap={14}>
            <Col gap={4} f1>
              <T k="tag" color={K.gold}>
                Current academic path
              </T>
              <T k="h1" color="#fff" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {info.label}
              </T>
              <T k="sm" color="#c9ceff">
                {lines}
              </T>
            </Col>
            <ArtIcon name={profile.path === 'HND' ? 'path-hnd' : profile.path === 'BTS' ? 'path-bts' : 'path-gce'} size={72} />
          </Row>
        </Hero>
      </Rise>

      <Col gap={8}>
        <Sect title="Your Exam" />
        <List>
          {profile.year ? (
            <RowI accessibilityLabel={`Year: ${profile.year.replace('-', ' ').toUpperCase()}`}>
              <ArtIcon name={profile.path === 'HND' ? 'path-hnd' : profile.path === 'BTS' ? 'path-bts' : 'path-gce'} size={36} />
              <Col f1>
                <T k="sm" color={p.sub}>
                  Year
                </T>
                <T k="b" w="800">
                  {profile.year.replace('-', ' ').toUpperCase()}
                </T>
              </Col>
            </RowI>
          ) : null}
          <RowI onPress={() => router.push('/change-path')} accessibilityRole="button" accessibilityLabel={`Exam: ${info.label}. Change academic path`}>
            <ArtIcon name="plan-exam" size={36} />
            <Col f1>
              <T k="sm" color={p.sub}>
                Exam
              </T>
              <T k="b" w="800">
                {info.label}
              </T>
            </Col>
            <Ms name="chevron_right" color={p.mute} />
          </RowI>
          <RowI accessibilityLabel={`Daily goal: ${plan.dailyQuestions} questions a day`}>
            <ArtIcon name="ui-flag" size={36} />
            <Col f1>
              <T k="sm" color={p.sub}>
                Daily goal
              </T>
              <T k="b" w="800">
                {plan.dailyQuestions} questions a day
              </T>
            </Col>
            <KPill upper tone="gold" label={PHASE_LABEL[plan.phase]} />
          </RowI>
          <RowI last onPress={() => router.push('/study-plan' as never)} accessibilityRole="button" accessibilityLabel={t('plan.title')}>
            <ArtIcon name="study-plan" size={36} />
            <Col f1>
              <T k="sm" color={p.sub}>
                {t('plan.title')}
              </T>
              <T k="b" w="800">
                See this week’s plan
              </T>
            </Col>
            <Ms name="chevron_right" color={p.mute} />
          </RowI>
        </List>
      </Col>

      <KCard tight borderColor={K.orange} lipColor={K.orange} style={{ gap: 12 }}>
        <Row gap={14}>
          <View style={{ width: 76, height: 76, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: p.orangeBg }}>
            <T k="h1" color={p.orangeInk}>
              {hasDate ? daysLeft : '—'}
            </T>
            <T k="tag" color={p.orangeInk}>
              {hasDate && daysLeft === 1 ? 'Day' : 'Days'}
            </T>
          </View>
          <Col gap={2} f1>
            <T k="tag" color={p.orangeInk}>
              Exam date
            </T>
            <T k="b" w="800">
              {hasDate ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to ${info.short}` : 'No date set yet'}
            </T>
            <T k="sm" color={p.sub}>
              I pace your plan to this date.
            </T>
          </Col>
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 4 }} accessibilityLabel="Exam session">
          {[{ iso: '', label: 'No date' }, ...sessions].map((x) => (
            <Chip key={x.iso || 'none'} label={x.label} on={(profile.examDate ?? '') === x.iso} onPress={() => useAcademicStore.getState().setExamDate(x.iso || undefined)} />
          ))}
        </ScrollView>
      </KCard>

      <Col gap={8}>
        <Sect title={hasPicked ? 'Your Subjects' : 'Subjects'} right={<LinkBtn label="Edit subjects" onPress={editSubjects} />} />
        {hasPicked ? null : (
          <T k="sm" color={p.sub}>
            You have not picked subjects yet, so everything for {info.short} is shown.
          </T>
        )}
        <List>
          {subjectList.map((sub, i) => {
            const theme = subjectTheme(sub.key);
            return (
              <RowI key={sub.id} last={i === subjectList.length - 1} accessibilityLabel={sub.code ? `${sub.name}, paper ${sub.code}` : sub.name}>
                {subjectArt(sub.id) ? <Image source={subjectArt(sub.id)} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} /> : <Ico bg={theme.tint} fg={theme.color} icon={sub.icon} />}
                <Col f1>
                  <T k="b" w="800">
                    {sub.name}
                  </T>
                  {sub.code ? (
                    <T k="sm" color={p.sub}>
                      Paper {sub.code}
                    </T>
                  ) : null}
                </Col>
              </RowI>
            );
          })}
        </List>
      </Col>

      <Btn tone="ghost" icon="swap_horiz" label="Change academic path" onPress={() => router.push('/change-path')} />
      <T k="sm" center color={p.mute}>
        Switching replaces everything in the app with the new path.
      </T>
    </SettingsPage>
  );
}
