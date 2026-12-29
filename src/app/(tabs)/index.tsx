import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { HomeHeader, LevelExamChips } from '@/components/home/HomeHeader';
import { ExamTearMoment, EXAM_ROLLS, LEVEL_LANDS, LevelUpMoment } from '@/components/home/HomeOverlays';
import { AskOllieFab, PowerUps, QuickWins, SubjectCards, ThisWeekCard } from '@/components/home/HomeSections';
import { FlightLayer, MomentStage } from '@/components/home/Moments';
import { BonusRow, openChipLabel, QuestsCard, type Quest } from '@/components/home/QuestsCard';
import { RateCard } from '@/components/home/RateCard';
import { DayDoneCard, DayFlip, UpNextCard } from '@/components/home/UpNextCard';
import { useHomeMomentsRun } from '@/components/home/useHomeMomentsRun';
import { useHomeExtras } from '@/components/home/useHomeExtras';
import { Reveal } from '@/components/ui/motion';
import { GiftHomeCard } from '@/components/invite/GiftHomeCard';
import { Screen } from '@/components/layout/Screen';
import { MR_OLI_CLEARANCE } from '@/components/tutor/FloatingMrOli';
import { dailyGoalFor, pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import {
  dailyChallengeFor,
  examDaysLeft,
  heroFor,
  missionTasks,
  nextStepFor,
  recommendationsFor,
  resumeFor,
  resumeFromPapers,
  todayFor,
  type Recommendation,
} from '@/data/home';
import { resolveMistakes } from '@/data/mistakes';
import { useT } from '@/i18n';
import { nextItem } from '@/lib/exam-plan';
import { planItemLabel } from '@/lib/plan-labels';
import { dayKey } from '@/lib/progress';
import { shouldAskRating } from '@/lib/rating';
import { minutesOf } from '@/lib/study-time';
import { todayPlan } from '@/lib/today';
import { useRevisionSummary } from '@/srs/summary';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useGoalCelebration } from '@/lib/useGoalCelebration';
import { useMilestoneAlerts } from '@/notifications/milestones';
import { useDownloadsStore } from '@/lessons/downloads';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useRatingStore } from '@/store/rating';
import { secOf, useStudyLog } from '@/store/studyLog';
import { useProgress } from '@/store/user';

export default function HomeScreen() {
  // Home's big moments (the streak lighting, quests finishing, level up...) fly sparks and coins between its parts.
  return (
    <MomentStage>
      <HomeBody />
    </MomentStage>
  );
}

function HomeBody() {
  const router = useRouter();
  const t = useT();
  useGoalCelebration();
  useMilestoneAlerts();
  const progress = useProgress();
  const { name, streak, level, xp, xpForNextLevel } = progress;
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const bestScores = usePapersStore((st) => st.best);
  const sessions = usePapersStore((st) => st.sessions);
  const mistakeItems = useMistakesStore((m) => m.items);
  // The review cards Revise can open on this path (the same count Practice shows).
  const revision = useRevisionSummary();
  const examPlan = useExamPlan();
  const studyDays = useStudyLog((s) => s.days);
  const weeklyGoal = useStudyLog((s) => s.weeklyGoal);
  const rating = useRatingStore();

  const todayKey = dayKey();
  const today = todayFor(progress.daily[todayKey], profile.path);
  const xpToday = today?.xp ?? 0;
  // The course (lessons) of the student's own path; paths without lessons yet offer their past papers instead.
  // Redraws when lessons approved after the app was built arrive (they can add a course, such as an HND programme).
  useDownloadsStore((s) => s.version);
  const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
  const lesson = useMemo(() => (course ? resumeFor(course, progress.lessonIds, t) : null), [course, progress.lessonIds, t]);
  const paper = useMemo(
    () => (course ? null : resumeFromPapers(profile.path, profile.subjects, sessions, bestScores, t)),
    [course, profile.path, profile.subjects, sessions, bestScores, t],
  );
  const lessonDetail = lesson ? (lesson.minutesLeft > 0 ? t('hx.quest.lessonDetail', { title: lesson.title, n: lesson.minutesLeft }) : t('home.allLessonsDone')) : undefined;
  const goal = dailyGoalFor(profile);
  const tasks = missionTasks(today, progress.activeToday, !!course, { streak, lessonDetail, goal, t });
  const hero = heroFor({ streak, longestStreak: progress.longestStreak, activeToday: progress.activeToday, hasLessons: !!course, tasks }, t);
  const examDays = examDaysLeft(profile.examDate);
  const mistakeCount = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);

  // Today's quests: the lesson (on paths with lessons), the questions, and the minutes of study (the weekly goal spread over
  // the week). The streak is not a quest here: it has its own chip at the top.
  const plan = todayPlan({ minutesToday: minutesOf(secOf(studyDays[todayKey])), weeklyGoal, due: revision.due, examDays: null });
  const quests: Quest[] = [
    ...tasks
      .filter((task) => !task.flame)
      .map((task): Quest => ({ id: task.id === 'lesson' ? 'lesson' : 'questions', icon: task.icon, title: task.id === 'lesson' ? t('hx.quest.lesson') : t('hx.quest.questions', { n: goal }), detail: task.detail, doneNote: task.detail, done: task.status.kind === 'done' })),
    { id: 'minutes', icon: 'schedule', title: t('hx.quest.minutes', { n: plan.target }), detail: '', doneNote: `${plan.done} min`, done: plan.left === 0, current: Math.min(plan.done, plan.target), total: plan.target },
  ];
  const dayComplete = quests.every((q) => q.done);

  // With an exam date, the next item of today's study plan leads; otherwise the quests do.
  const planNext = nextItem(examPlan?.today ?? null);
  const planHref = planNext ? planItemHref(planNext) : null;
  const step = nextStepFor({
    tasks,
    lesson,
    lessonsDone: progress.lessonIds.length,
    goal,
    answered: today?.questions ?? 0,
    pathShort: info.short,
    plan: planNext && planHref && examPlan?.today ? { item: planNext, label: planItemLabel(planNext, t), href: planHref, studied: examPlan.today.studied, target: examPlan.today.target } : null,
    due: revision.due,
    mistakeCount,
  }, t);
  const openLesson = () => router.push(lesson?.href ?? '/learn');
  const startQuest = (id: Quest['id']) => (id === 'lesson' ? openLesson() : id === 'questions' ? router.push('/quiz') : router.push(step.href as never));

  // Mistakes to fix, weak lessons and fresh papers; a paper in progress first on a path without lessons. Nothing that the Up next card already opens.
  const recs = recommendationsFor({
    path: profile.path,
    course,
    doneIds: progress.lessonIds,
    scores: progress.scores,
    subjectIds: profile.subjects,
    best: bestScores,
    mistakeCount,
    exclude: [step.href, ...(paper ? [paper.href] : [])],
    t,
  });
  const resumePaper: Recommendation[] =
    paper?.started
      ? [{ id: 'resume-paper', subject: paper.subjectLabel, tag: t('home.percentDone', { n: paper.progress }), bg: '#e8ebff', fg: '#183ce6', xp: 0, title: paper.title, minutes: paper.minutesLeft, href: paper.href }]
      : [];
  const powerUps = [...resumePaper, ...recs];
  const challenge = dailyChallengeFor(profile, goal, t);
  const askRating = shouldAskRating({ state: rating, today: todayKey, activeDays: Object.keys(progress.daily).length, dayComplete });

  const rewardLabel = step.reward && /^\+\d+ XP$/.test(step.reward) ? step.reward : null;
  const moreLabel = step.kind === 'lesson' && rewardLabel ? t('hx.done.more', { reward: rewardLabel }) : rewardLabel ? `${step.cta} (${rewardLabel})` : step.cta;

  // What is new since Home last showed it, played one moment after another (canvas "BoshPlus Home animations").
  const startLabel = t('hx.quest.start');
  // The bigger once-only moments (a freeze that saved a day, coming back, a countdown milestone, the Sunday recap).
  useHomeExtras();
  const { run, weekLight, weekWaiting, onScroll } = useHomeMomentsRun({
    today: todayKey,
    safe: progress.activeToday,
    streak,
    quests: quests.map((q) => ({ id: q.id, done: q.done, label: openChipLabel(q, startLabel) })),
    xp: xpToday,
    dayDone: dayComplete,
    level,
    examDays,
  });
  const [closed, setClosed] = useState<{ level?: number; exam?: number }>({});
  const m = run?.moments;
  const at = run?.plan;
  // One object per run: the quests card counts the coins in against it.
  const questsMoment = useMemo(
    () => (run && run.plan.quests !== null ? { at: run.plan.quests, ids: run.moments.quests.map((q) => q.id), labels: Object.fromEntries(run.moments.quests.map((q) => [q.id, q.from])), xpFrom: run.moments.xpFrom } : null),
    [run],
  );
  const levelMoment = m?.level && at?.level != null ? { at: at.level + LEVEL_LANDS, from: m.level.from } : null;
  const examMoment = m?.exam && at?.exam != null ? { at: at.exam + EXAM_ROLLS, from: m.exam.from } : null;
  const dayDoneCard = (celebrate: number | null) => (
    <DayDoneCard name={name} streak={streak} xpToday={xpToday} minutes={plan.done} lessons={today?.lessons ?? 0} more={moreLabel} onMore={() => router.push(step.href as never)} celebrate={celebrate} />
  );
  const upNextCard = <UpNextCard hero={hero} step={step} onPress={() => router.push(step.href as never)} />;

  return (
    <View style={{ flex: 1 }}>
    <Screen bottomPad={MR_OLI_CLEARANCE} overlay={<AskOllieFab />} onScroll={onScroll}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
        <View style={{ gap: 14 }}>
          <HomeHeader name={name} streak={streak} safeToday={progress.activeToday} ignite={at?.streak} />
          <Reveal index={0} step={80}>
            <LevelExamChips level={level} xp={xp} xpForNextLevel={xpForNextLevel} examDays={examDays} examShort={info.short} levelMoment={levelMoment} examMoment={examMoment} />
          </Reveal>
          <GiftHomeCard />
          <Reveal index={1} step={80}>
            {dayComplete && at?.dayDone != null ? (
              <DayFlip at={at.dayDone} front={upNextCard} back={dayDoneCard(at.dayDone + 600)} />
            ) : dayComplete ? (
              dayDoneCard(null)
            ) : (
              upNextCard
            )}
          </Reveal>
          <Reveal index={2} step={80}>
            <QuestsCard quests={quests} xpToday={xpToday} onQuest={startQuest} moment={questsMoment} />
          </Reveal>
          {dayComplete ? (
            <Reveal index={3} step={80}>
              <BonusRow xp={challenge.xp} onPress={() => router.push('/quiz')} />
            </Reveal>
          ) : null}
          {askRating ? (
            <Reveal index={4} step={80}>
              <RateCard name={name} />
            </Reveal>
          ) : null}
        </View>

        <View style={{ marginTop: 20, gap: 20 }}>
          <Reveal index={4} step={80}>
            <ThisWeekCard light={weekLight} waiting={weekWaiting} />
          </Reveal>
          <Reveal index={5} step={80}>
            <QuickWins due={revision.due} mistakes={mistakeCount} bossXp={challenge.xp} showBoss={!dayComplete} />
          </Reveal>
          <Reveal index={6} step={80}>
            <SubjectCards />
          </Reveal>
          <Reveal index={7} step={80}>
            <PowerUps items={powerUps} onOpen={(r) => router.push(r.href)} />
          </Reveal>
        </View>
      </View>
      <FlightLayer />
    </Screen>
      {run && m?.exam && at?.exam != null && closed.exam !== run.id ? (
        <ExamTearMoment at={at.exam} from={m.exam.from} to={m.exam.to} short={info.short} onDone={() => setClosed((c) => ({ ...c, exam: run.id }))} />
      ) : null}
      {run && m?.level && at?.level != null && closed.level !== run.id ? (
        <LevelUpMoment at={at.level} from={m.level.from} to={m.level.to} onDone={() => setClosed((c) => ({ ...c, level: run.id }))} />
      ) : null}
    </View>
  );
}
