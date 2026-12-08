import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { LearnPath, type UpNextInfo } from '@/components/learn/LearnPath';
import { GoalSheet, LessonPreviewSheet, ShortOnTimeSheet, StarsSheet, SubjectsSheet, type QuickOption, type SubjectRow } from '@/components/learn/LearnSheets';
import { FinishByCard, LearnChip, LearnHeader, NoLessonsView, StateStrip, UnitBanner, type BannerOffline } from '@/components/learn/LearnTop';
import { UnitCompleteModal, type UnitCompleteInfo } from '@/components/learn/UnitComplete';
import { LockedSheet } from '@/components/learn/LockedSheet';
import { showMoment } from '@/components/moments/host';
import { UnitPickerSheet } from '@/components/learn/UnitPickerSheet';
import { getSubject, pathInfo } from '@/academic';
import { resolveSpecialtyId } from '@/academic/syllabus';
import { subjectArt } from '@/academic/subject-art';
import type { AcademicPath } from '@/academic/types';
import { courseLessons, currentLesson, findLesson, getActiveCourse, lessonScoreKey, studentCourses, unitTestQuestions } from '@/content';
import { currentUnitId, daysAway, finishPlan, lessonSections, lessonsByDay, lessonsThisWeek, lockedPrompt, nextStep, questSteps, quickMinutes, unitRows, unitSummary, type LockedPrompt, type QuestStep } from '@/data/learn';
import { lessonHelpPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { useLearnStore } from '@/learn/store';
import { unitWorld } from '@/learn/worlds';
import { availability, newLessonIds, saveLessons, sizeLabel, syncLessons, unitDownloads, useDownloadsStore } from '@/lessons/downloads';
import { useOnline } from '@/lessons/online';
import { haptic } from '@/lib/haptics';
import { addDays, dayKey } from '@/lib/progress';
import { weekStart } from '@/lib/study-time';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useRevisionSummary } from '@/srs/summary';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';

/** The path is drawn on the design's phone width and no wider than a large phone, so it stays a path on a tablet. */
const MAX_PATH = 420;

/** "A Level Chemistry": the level as students say it, before a subject's name. */
const LEVEL_WORD: Record<AcademicPath, string> = { GCE_AL: 'A Level', GCE_OL: 'O Level', HND: 'HND', BTS: 'BTS' };

/**
 * Learn (canvas "BoshPlus Learn redesign", board A · Path first): the subject and unit, the unit banner, small chips for the
 * weekly goal and review, one strip for anything different today, then the quest path with the next lesson's card on it.
 * Lesson previews, stars, subjects, the weekly goal, units and locked lessons open as sheets over the path.
 */
export default function LearnScreen() {
  const router = useRouter();
  const t = useT();
  const { width: screen } = useWindowDimensions();
  const { streak, level, lessonIds, scores, name } = useProgress();
  const profile = useAcademicProfile();
  const language = useSettingsStore((s) => s.language);
  const online = useOnline();
  // Lessons approved after this app was built: `version` redraws the path when they change.
  useDownloadsStore((s) => s.version);
  const downloadIndex = useDownloadsStore((s) => s.index);
  const downloadSeen = useDownloadsStore((s) => s.seen);
  const downloadSaved = useDownloadsStore((s) => s.saved);
  const lastError = useDownloadsStore((s) => s.lastError);
  const markSeen = useDownloadsStore((s) => s.markSeen);
  const savingByUnit = useDownloadsStore((s) => s.saving);
  // The course the student picked (redraws when it changes), the weekly goal and where they stopped in lessons.
  useLearnStore((s) => s.courseByPath[profile.path]);
  const chooseCourse = useLearnStore((s) => s.chooseCourse);
  const weeklyGoal = useLearnStore((s) => s.weeklyGoal);
  const setWeeklyGoal = useLearnStore((s) => s.setWeeklyGoal);
  const places = useLearnStore((s) => s.places);
  const clearPlace = useLearnStore((s) => s.clearPlace);
  // The unit the student just finished, for the "unit finished" moment.
  const celebrate = useLearnStore((s) => s.celebrate);
  const setCelebrate = useLearnStore((s) => s.setCelebrate);
  const daily = useUserStore((s) => s.daily);
  const lastActive = useUserStore((s) => s.lastActive);
  const revision = useRevisionSummary();
  const specialty = resolveSpecialtyId(profile.path, profile.specialization);
  const sync = useCallback(
    (force?: boolean) => void syncLessons({ path: profile.path, lang: language === 'fr' ? 'fr' : 'en', subjects: profile.subjects, specialty, force }),
    [profile.path, profile.subjects, specialty, language],
  );
  useFocusEffect(useCallback(() => sync(), [sync]));

  const courses = studentCourses(profile.path, profile.subjects, profile.specialization);
  const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
  // A unit chosen in Search arrives as a parameter and is shown first.
  const { unit: unitParam } = useLocalSearchParams<{ unit?: string }>();
  const [picked, setPicked] = useState<string | null>(unitParam ?? null);
  // A subject of the student's with no lessons yet, when they chose it in Your subjects.
  const [emptySubject, setEmptySubject] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'units' | 'subjects' | 'goal' | 'short' | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [starsFor, setStarsFor] = useState<string | null>(null);
  const [locked, setLocked] = useState<{ prompt: LockedPrompt; about: string } | null>(null);

  const today = dayKey();
  const monday = weekStart(today);
  const subjectRows: SubjectRow[] = [
    ...courses.map((c): SubjectRow => {
      const all = courseLessons(c);
      const next = currentLesson(c, lessonIds);
      const ui = next ? c.units.findIndex((u) => u.lessons.some((l) => l.id === next.id)) : -1;
      return {
        key: c.id,
        name: c.subject,
        picture: subjectArt(c.subjectId) ?? null,
        courseId: c.id,
        current: !emptySubject && c.id === course?.id,
        done: all.filter((l) => lessonIds.includes(l.id)).length,
        total: all.length,
        where: ui >= 0 ? t('lp.unitN', { n: ui + 1 }) : null,
      };
    }),
    // The student's own subjects that have no lessons yet, so they can see that, and what still works for them.
    ...profile.subjects
      .filter((id) => !courses.some((c) => c.subjectId === id) && getSubject(id)?.academicPath === profile.path && !(specialty && id === specialty))
      .map((id): SubjectRow => ({ key: id, name: getSubject(id)?.name ?? id, picture: subjectArt(id) ?? null, courseId: null, current: emptySubject === id, done: 0, total: 0, where: null })),
  ];
  const pickSubject = (row: SubjectRow) => {
    haptic.select();
    setSheet(null);
    if (row.courseId) {
      setEmptySubject(null);
      if (row.courseId !== course?.id) chooseCourse(profile.path, row.courseId);
      setPicked(null);
    } else setEmptySubject(row.key);
  };
  const subjectsSheet = (
    <SubjectsSheet
      visible={sheet === 'subjects'}
      rows={subjectRows}
      onPick={pickSubject}
      onChange={() => {
        setSheet(null);
        router.push({ pathname: '/change-path', params: { mode: 'subjects' } });
      }}
      onClose={() => setSheet(null)}
    />
  );

  // A subject with no lessons yet (picked in Your subjects), or a path with no course at all.
  if (!course || emptySubject) {
    const subject = emptySubject ? getSubject(emptySubject) : undefined;
    const label = subject ? `${LEVEL_WORD[profile.path]} ${subject.name}` : pathInfo(profile.path).short;
    return (
      <Screen header={subject ? undefined : <AppHeader streak={streak} level={level} />}>
        <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
          {subject ? (
            <LearnHeader
              picture={subjectArt(subject.id) ?? null}
              icon={subject.icon}
              accent="#3d5afe"
              tag={pathInfo(profile.path).short.toUpperCase()}
              title={subject.name}
              onSubjects={() => setSheet('subjects')}
              onUnits={() => setSheet('subjects')}
              onSearch={() => router.push('/search' as never)}
              subjectsLabel={t('lp.subjectsA11y', { subject: subject.name })}
              unitsLabel={t('lp.subjectsA11y', { subject: subject.name })}
            />
          ) : null}
          <NoLessonsView
            title={subject ? t('lp.noLessonsTitle', { subject: label }) : t('lx.empty.title', { label })}
            body={subject ? t('lp.noLessonsBody') : t('lx.empty.body', { label })}
            onPractise={() => router.push(subject ? { pathname: '/practice-topic', params: { subject: subject.id } } : '/(tabs)/practice')}
            onPapers={() => router.push('/past-questions')}
            onSwitch={() => setSheet('subjects')}
            canSwitch={subjectRows.some((r) => r.courseId)}
          />
        </View>
        {subjectsSheet}
      </Screen>
    );
  }

  // A unit picked in another course (or one that went away) falls back to where the student is up to.
  const unit = picked && (picked === 'all' || course.units.some((u) => u.id === picked)) ? picked : currentUnitId(course, lessonIds);
  const unitIndex = course.units.findIndex((u) => u.id === unit);
  const shownUnit = unitIndex >= 0 ? course.units[unitIndex] : null;
  const world = unitWorld(shownUnit?.id);
  const allLessons = courseLessons(course);
  const courseDone = allLessons.filter((l) => lessonIds.includes(l.id)).length;
  const step = nextStep(course, lessonIds, scores, daysAway(lastActive, today));
  const next = currentLesson(course, lessonIds);
  const ref = findLesson(profile.path, next?.id);
  const steps = questSteps(course, unit, lessonIds, scores);
  const unitLessons = shownUnit?.lessons ?? allLessons;
  const unitDone = unitLessons.filter((l) => lessonIds.includes(l.id)).length;

  // New lessons in the unit on screen: arrived since the student last looked, and not done yet.
  const fresh = newLessonIds(
    unitLessons.filter((l) => !lessonIds.includes(l.id)).map((l) => l.id),
    { index: downloadIndex, seen: downloadSeen },
  );
  const freshSet = new Set(fresh);
  const freshTitles = unitLessons.filter((l) => freshSet.has(l.id)).map((l) => l.title);
  const freshSaved = fresh.every((id) => !!downloadSaved[id]);
  const needNet = unitLessons.filter((l) => !lessonIds.includes(l.id) && availability(l, { index: downloadIndex }) === 'online').length;

  const width = Math.min(screen - 32, MAX_PATH);
  const boss = shownUnit ? (steps.find((s): s is Extract<QuestStep, { kind: 'test' }> => s.kind === 'test') ?? null) : null;
  const nextUnit = unitIndex >= 0 && unitIndex < course.units.length - 1 ? { number: unitIndex + 2, title: course.units[unitIndex + 1].title, lessons: course.units[unitIndex + 1].lessons.length } : null;
  const placeOf = (id: string) => {
    const place = places[id];
    return place && place.block > 0 ? place : null;
  };
  const upNext: UpNextInfo | null =
    ref && steps.some((s) => s.kind === 'now')
      ? { lesson: ref.lesson, numberInUnit: ref.numberInUnit, inUnit: ref.unit.lessons.length, sections: lessonSections(ref.lesson), where: availability(ref.lesson, { index: downloadIndex }), place: placeOf(ref.lesson.id) }
      : null;
  const weekDone = lessonsThisWeek(daily, profile.path, today, monday);
  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  const longDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' });

  // Board "Save a unit for offline": units holding lessons approved after the app was built.
  const unitOffline = shownUnit ? unitDownloads(shownUnit.id, { index: downloadIndex, saved: downloadSaved }) : null;
  const bannerOffline: BannerOffline | null = !shownUnit || !unitOffline
    ? null
    : savingByUnit[shownUnit.id] !== undefined
      ? { state: 'saving', done: unitOffline.saved, total: unitOffline.total }
      : unitOffline.saved >= unitOffline.total
        ? { state: 'saved' }
        : {
            state: 'need',
            count: unitOffline.total - unitOffline.saved,
            size: sizeLabel(unitOffline.bytes),
            onSave: () => {
              haptic.tap();
              // Asked for by the student, so it saves on any connection.
              const title = shownUnit.title;
              const size = sizeLabel(unitOffline.bytes);
              void saveLessons(unitOffline.ids, shownUnit.id).then((n) => {
                // Saved: the page flies into the phone (canvas "BoshPlus more app moments", board 7).
                if (n > 0) showMoment({ kind: 'offline', props: { title, meta: t('mo.offline.lessons', { n, size }), art: 'quest-lesson' } });
              });
            },
          };

  // Board "Finish-by date": only with an exam date ahead and a weekly goal.
  const plan = finishPlan(allLessons.length - courseDone, weeklyGoal, today, profile.examDate, addDays);
  const examLabel = pathInfo(profile.path).short;
  const finishCard = plan ? (
    <FinishByCard
      tag={weeklyGoal === 1 ? t('lp.fbTag1', { subject: course.subject }) : t('lp.fbTag', { subject: course.subject, n: weeklyGoal })}
      title={t('lp.fbTitle', { date: longDay(plan.finish) })}
      meta={`${allLessons.length - courseDone === 1 ? t('lp.fbLeft1') : t('lp.fbLeft', { n: allLessons.length - courseDone })} · ${plan.weeks === 1 ? t('lp.fbWeeks1') : t('lp.fbWeeks', { n: plan.weeks })}`}
      a11y={t('lp.fbA11y', { date: longDay(plan.finish), exam: examLabel, examDate: longDay(profile.examDate!) })}
      at={(plan.weeks * 7) / plan.daysToExam}
      examLabel={examLabel}
      note={plan.tight ? null : plan.spareDays >= 60 ? t('lp.fbSpareMonths', { n: Math.round(plan.spareDays / 30) }) : t('lp.fbSpareWeeks', { n: Math.max(1, Math.round(plan.spareDays / 7)) })}
      tight={
        plan.tight
          ? `${weeklyGoal === 1 ? t('lp.fbTight1', { date: longDay(plan.finish) }) : t('lp.fbTight', { g: weeklyGoal, date: longDay(plan.finish) })} ${plan.faster ? t('lp.fbFaster', { g: plan.faster.goal, date: longDay(plan.faster.finish) }) : t('lp.fbTightTop')}`
          : null
      }
      onChange={() => setSheet('goal')}
    />
  ) : null;

  // Board "Short on time?": the next lesson, a few flashcards, a few questions from the unit the student is in.
  const quickUnit = ref?.unit ?? shownUnit;
  const cardsReady = Math.min(5, revision.due + revision.fresh);
  const quickQuestions = quickUnit && quickUnit.lessons.some((l) => lessonIds.includes(l.id)) ? Math.min(3, unitTestQuestions(quickUnit).length) : 0;
  const quickOptions: QuickOption[] = [];
  if (ref) {
    const { lesson } = ref;
    quickOptions.push({ key: 'lesson', art: 'quest-lesson', title: t('lp.shortLesson'), meta: t('lp.shortLessonMeta', { title: lesson.title, n: lesson.minutes }), time: t('lp.minTag', { n: lesson.minutes }), onPress: () => {
      setSheet(null);
      setPreview(lesson.id);
    } });
  }
  if (cardsReady > 0) {
    quickOptions.push({ key: 'cards', art: 'review-cards', title: cardsReady === 1 ? t('lp.shortCards1') : t('lp.shortCards', { n: cardsReady }), meta: t('lp.shortCardsMeta'), time: t('lp.aboutMinTag', { n: quickMinutes(cardsReady) }), onPress: () => {
      setSheet(null);
      router.push({ pathname: '/revise', params: { limit: String(cardsReady) } });
    } });
  }
  if (quickUnit && quickQuestions > 0) {
    const unitId = quickUnit.id;
    quickOptions.push({ key: 'questions', art: 'explore-quiz', title: quickQuestions === 1 ? t('lp.shortQuestions1') : t('lp.shortQuestions', { n: quickQuestions }), meta: t('lp.shortQuestionsMeta', { unit: quickUnit.title }), time: t('lp.aboutMinTag', { n: quickMinutes(quickQuestions) }), onPress: () => {
      setSheet(null);
      router.push({ pathname: '/quiz', params: { unit: unitId, quick: String(quickQuestions) } });
    } });
  }

  // Board "Unit finished": once, for the unit the student just finished in this course.
  const finishedIndex = celebrate ? course.units.findIndex((u) => u.id === celebrate) : -1;
  const finishedUnit = finishedIndex >= 0 ? course.units[finishedIndex] : null;
  const unitComplete: UnitCompleteInfo | null = finishedUnit
    ? {
        number: finishedIndex + 1,
        units: course.units.length,
        title: finishedUnit.title,
        ...unitSummary(finishedUnit, scores),
        next: finishedIndex < course.units.length - 1 ? { number: finishedIndex + 2, title: course.units[finishedIndex + 1].title } : null,
        hasTest: unitTestQuestions(finishedUnit).length > 0,
      }
    : null;

  const openLesson = (id: string, resume = false) => router.push({ pathname: '/lesson', params: resume ? { id, resume: '1' } : { id } });
  const openTest = (unitId: string) => router.push({ pathname: '/quiz', params: { unit: unitId } });
  const upTo = ref ? { id: ref.lesson.id, number: ref.number, title: ref.lesson.title, minutes: ref.lesson.minutes } : null;
  const onStep = (s: QuestStep) => {
    if (s.kind === 'done') {
      haptic.tap();
      setStarsFor(s.lessonId);
    } else if (s.kind === 'now' || s.kind === 'open') {
      haptic.tap();
      setPreview(s.lessonId);
    } else if (s.kind === 'test' && s.state !== 'locked') {
      haptic.tap();
      openTest(s.unitId);
    } else {
      // A locked step explains itself and offers the lesson the student is up to.
      haptic.warning();
      if (s.kind === 'locked') setLocked({ prompt: lockedPrompt(s.message, upTo), about: s.title });
      else if (s.kind === 'test') setLocked({ prompt: lockedPrompt(s.message, upTo), about: t('lx.unitTest') });
    }
  };
  const pickUnit = (id: string) => {
    haptic.select();
    setSheet(null);
    setPicked(id);
  };

  // What is different today: the connection first, then at most one other strip, then new lessons.
  const connection = !online ? (
    <StateStrip art="icon-offline" title={t('ln.offlineTitle')} body={needNet ? t('ln.offlineSome', { n: needNet }) : t('ln.offlineAll')} />
  ) : lastError ? (
    <StateStrip art="icon-sync-failed" title={t('ln.checkFailedTitle')} body={t('ln.checkFailed')} action={t('ln.tryAgain')} onAction={() => sync(true)} />
  ) : null;
  const first = (name || '').trim().split(/\s+/)[0];
  const situation =
    step.kind === 'test' ? (
      <StateStrip art="level-boss" tone="gold" title={t('ln.why.test', { n: step.unitNumber })} body={t('ln.testLine', { unit: step.unit.title, q: step.questions })} action={t('lp.takeIt')} onAction={() => openTest(step.unit.id)} />
    ) : step.kind === 'lesson' && step.why === 'welcome-back' ? (
      <StateStrip picture={images.wave} title={first && first !== 'Student' ? t('lp.welcomeBackName', { name: first }) : t('ln.why.back')} body={t('lp.welcomeBody', { title: step.lesson.title, min: step.lesson.minutes })} />
    ) : step.kind === 'catchup' ? (
      <StateStrip art="icon-lesson-added" title={t('lp.addedTo', { n: step.unitNumber })} body={t('lp.addedBody')} />
    ) : step.kind === 'done' ? (
      <StateStrip picture={images.trophy} tone="mint" title={t('lp.courseDone', { subject: course.subject })} body={t('lp.courseDoneBody')} />
    ) : null;

  const previewRef = preview ? findLesson(profile.path, preview) : undefined;
  const starsRef = starsFor ? findLesson(profile.path, starsFor) : undefined;
  const dayLetters = t('lp.dayLetters').split(',');
  const unitWord = shownUnit ? t('lp.unitOf', { n: unitIndex + 1, total: course.units.length }) : t('lx.whole');

  return (
    <Screen>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14 }}>
        <LearnHeader
          picture={subjectArt(course.subjectId) ?? null}
          icon={course.icon}
          accent={course.theme.accent}
          tag={`${course.subject} · ${unitWord}`.toUpperCase()}
          title={shownUnit?.title ?? t('lx.whole')}
          onSubjects={() => setSheet('subjects')}
          onUnits={() => setSheet('units')}
          onSearch={() => router.push('/search' as never)}
          subjectsLabel={t('lp.subjectsA11y', { subject: course.subject })}
          unitsLabel={t('lx.changeUnit', { where: unitWord, title: shownUnit?.title ?? t('lx.whole') })}
        />
        <UnitBanner
          tag={(shownUnit ? `${t('lp.unitN', { n: unitIndex + 1 })} · ${world ? t(world.name) : shownUnit.title}` : t('lx.whole')).toUpperCase()}
          world={world ? { picture: world.picture, bg: world.bg, edge: world.edge, sub: world.sub, label: t('lp.worldA11y', { world: t(world.name) }) } : null}
          blurb={shownUnit?.blurb ?? t('lx.units', { subject: course.subject, n: course.units.length })}
          done={unitDone}
          total={unitLessons.length}
          courseLine={t('lp.courseLine', { done: courseDone, total: allLessons.length })}
          offline={bannerOffline}
        />
        {finishCard}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <LearnChip art="study-plan" label={weeklyGoal ? t('lp.goalChip', { done: Math.min(weekDone, weeklyGoal), goal: weeklyGoal }) : t('lp.goalSet')} onPress={() => setSheet('goal')} />
          {revision.due > 0 ? <LearnChip art="review-cards" label={t('lp.cardsChip', { n: revision.due })} onPress={() => router.push('/revise')} /> : null}
          {quickOptions.length ? <LearnChip art="ui-clock" label={t('lp.shortChip')} onPress={() => setSheet('short')} /> : null}
        </View>
        {connection}
        {situation}
        {freshTitles.length ? (
          <StateStrip
            art="icon-new-lessons"
            tone="gold"
            title={freshTitles.length === 1 ? t('dl.newTitleOne') : t('dl.newTitle', { n: freshTitles.length })}
            body={freshSaved ? t('lp.newSaved') : t('lp.newNotSaved')}
            onClose={() => markSeen(fresh)}
            closeLabel={t('dl.dismiss')}
          />
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 22, paddingBottom: 32 }}>
        <LearnPath
          pathKey={course.id}
          steps={steps}
          width={width}
          scores={scores}
          dueByLesson={revision.dueByLesson}
          freshIds={freshSet}
          upNext={upNext}
          boss={boss}
          bossUnitTitle={shownUnit?.title ?? null}
          nextUnit={nextUnit}
          onStep={onStep}
          onStart={(id, resume) => {
            haptic.tap();
            openLesson(id, resume);
          }}
          onRestart={(id) => {
            haptic.tap();
            clearPlace(id);
            openLesson(id);
          }}
          onReview={() => router.push('/revise')}
        />
      </View>

      <UnitPickerSheet visible={sheet === 'units'} subject={course.subject} rows={unitRows(course, lessonIds)} selected={unit} onPick={pickUnit} onClose={() => setSheet(null)} />
      {subjectsSheet}
      <GoalSheet
        visible={sheet === 'goal'}
        goal={weeklyGoal}
        byDay={lessonsByDay(daily, profile.path, monday, addDays)}
        todayIndex={Math.max(0, Math.min(6, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${monday}T00:00:00Z`)) / 86_400_000)))}
        dayLetters={dayLetters.length === 7 ? dayLetters : ['M', 'T', 'W', 'T', 'F', 'S', 'S']}
        onSave={(n) => {
          haptic.select();
          setWeeklyGoal(n);
          setSheet(null);
        }}
        onReminders={() => {
          setSheet(null);
          router.push('/settings/alerts');
        }}
        onClose={() => setSheet(null)}
      />
      <LessonPreviewSheet
        lesson={previewRef?.lesson ?? null}
        tag={previewRef ? t('lp.previewTag', { u: course.units.indexOf(previewRef.unit) + 1, i: previewRef.numberInUnit, n: previewRef.unit.lessons.length }).toUpperCase() : ''}
        sections={previewRef ? lessonSections(previewRef.lesson) : []}
        where={previewRef ? availability(previewRef.lesson, { index: downloadIndex }) : 'app'}
        done={!!previewRef && lessonIds.includes(previewRef.lesson.id)}
        onClose={() => setPreview(null)}
        onStart={() => {
          if (!previewRef) return;
          setPreview(null);
          openLesson(previewRef.lesson.id, !!placeOf(previewRef.lesson.id));
        }}
        onAsk={() => {
          if (!previewRef) return;
          setPreview(null);
          openTutorWith(lessonHelpPrompt(previewRef.lesson.title, course.subject, language), previewRef.lesson.id);
        }}
      />
      <StarsSheet
        lesson={starsRef?.lesson ?? null}
        tag={starsRef ? t('lp.finishedTag', { u: course.units.indexOf(starsRef.unit) + 1, i: starsRef.numberInUnit }).toUpperCase() : ''}
        score={starsRef ? scores[lessonScoreKey(starsRef.lesson.id)] : undefined}
        onClose={() => setStarsFor(null)}
        onQuiz={() => {
          if (!starsRef) return;
          setStarsFor(null);
          router.push({ pathname: '/quiz', params: { lesson: starsRef.lesson.id } });
        }}
        onRead={() => {
          if (!starsRef) return;
          setStarsFor(null);
          openLesson(starsRef.lesson.id);
        }}
      />
      <LockedSheet
        prompt={locked?.prompt ?? null}
        about={locked?.about}
        progress={ref ? { done: ref.unit.lessons.filter((l) => lessonIds.includes(l.id)).length, total: ref.unit.lessons.length } : null}
        onGo={(id) => {
          setLocked(null);
          setPreview(id);
        }}
        onClose={() => setLocked(null)}
      />
      <ShortOnTimeSheet visible={sheet === 'short'} options={quickOptions} onClose={() => setSheet(null)} />
      <UnitCompleteModal
        info={unitComplete}
        onClose={() => setCelebrate(null)}
        onTest={() => {
          if (!finishedUnit) return;
          setCelebrate(null);
          openTest(finishedUnit.id);
        }}
        onNext={() => {
          setCelebrate(null);
          if (finishedIndex >= 0 && finishedIndex < course.units.length - 1) setPicked(course.units[finishedIndex + 1].id);
        }}
      />
    </Screen>
  );
}
