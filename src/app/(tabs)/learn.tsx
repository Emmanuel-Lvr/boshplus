import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { Btn, IconBtn, KCard, Ms, T, kp } from '@/components/kit';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { CourseChips, LearnProgress, LessonsStatus, ReviewCard, UpNextCard, WeeklyGoalCard } from '@/components/learn/LearnCards';
import { LockedSheet } from '@/components/learn/LockedSheet';
import { NewLessonsCard } from '@/components/learn/NewLessonsCard';
import { layoutQuest, QuestPath } from '@/components/learn/QuestPath';
import { UnitPickerSheet } from '@/components/learn/UnitPickerSheet';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Icon } from '@/components/ui/Icon';
import { pathInfo } from '@/academic';
import { resolveSpecialtyId } from '@/academic/syllabus';
import { subjectArt } from '@/academic/subject-art';
import { currentLesson, findLesson, getActiveCourse, studentCourses, unitComplete, unitScoreKey, type Course } from '@/content';
import { currentUnitId, daysAway, lessonsThisWeek, lockedPrompt, nextStep, questSteps, reviewSuggestions, unitRows, type LockedPrompt, type QuestStep, type ReviewItem } from '@/data/learn';
import { resolveMistakes } from '@/data/mistakes';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useLearnStore } from '@/learn/store';
import { availability, newLessonIds, syncLessons, useDownloadsStore } from '@/lessons/downloads';
import { useOnline } from '@/lessons/online';
import { dayKey } from '@/lib/progress';
import { weekStart } from '@/lib/study-time';
import { useRevisionSummary } from '@/srs/summary';
import { useMistakesStore } from '@/store/mistakes';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';

/** The row at the top of Learn: the subject's picture, the unit on screen (tap it to switch units) and Search. It scrolls with the page. */
function LearnHeader({ course, unit, onOpenUnits }: { course: Course; unit: string; onOpenUnits: () => void }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const art = subjectArt(course.subjectId);
  const picked = course.units.findIndex((u) => u.id === unit);
  const where = picked >= 0 ? t('lx.unitOf', { subject: course.subject, n: picked + 1, total: course.units.length }) : t('lx.units', { subject: course.subject, n: course.units.length });
  const title = picked >= 0 ? course.units[picked].title : t('lx.whole');

  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {art ? (
        <Image source={art} contentFit="cover" style={{ width: 52, height: 52, borderRadius: 16 }} accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: course.theme.accent }}>
          <Icon name={course.icon} size={28} color="#ffffff" />
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={t('lx.changeUnit', { where, title })} onPress={onOpenUnits} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }}>
        <T k="tag" color={p.primary} numberOfLines={1}>
          {where}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <T k="h2" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flexShrink: 1 }}>
            {title}
          </T>
          <Ms name="expand_more" color={p.text} />
        </View>
      </Pressable>
      <IconBtn solid icon="search" label={t('lx.search')} onPress={() => router.push('/search' as never)} />
    </View>
  );
}

/** Shown for a path whose lessons are not written yet: nothing from another path stands in for them. */
function NoLessons({ label }: { label: string }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
      <KCard style={{ alignItems: 'center', gap: 8 }}>
        <MascotImage source={images.thinking} contentFit="contain" style={{ width: 132, height: 143 }} accessibilityLabel="Ollie is thinking" />
        <T k="h3" center>
          {t('lx.empty.title', { label })}
        </T>
        <T k="b" center color={p.sub}>
          {t('lx.empty.body', { label })}
        </T>
        <Btn label={t('lx.empty.cta')} trailingIcon="arrow_forward" onPress={() => router.push('/past-questions')} style={{ alignSelf: 'stretch', marginTop: 8 }} />
      </KCard>
    </View>
  );
}

/** The path is drawn on the design's phone width and no wider than a large phone, so it stays a path on a tablet. */
const MAX_PATH = 448;

export default function LearnScreen() {
  const router = useRouter();
  const t = useT();
  const { width: screen } = useWindowDimensions();
  const { streak, level, lessonIds, scores, name } = useProgress();
  const profile = useAcademicProfile();
  const language = useSettingsStore((s) => s.language);
  const online = useOnline();
  // Lessons approved after this app was built: the list is refreshed when Learn opens (at most every 30 minutes), and
  // `version` redraws the path when it changes.
  useDownloadsStore((s) => s.version);
  const downloadIndex = useDownloadsStore((s) => s.index);
  const downloadSeen = useDownloadsStore((s) => s.seen);
  const downloadSaved = useDownloadsStore((s) => s.saved);
  const lastError = useDownloadsStore((s) => s.lastError);
  const markSeen = useDownloadsStore((s) => s.markSeen);
  // The course the student picked (redraws when it changes), and their weekly goal.
  useLearnStore((s) => s.courseByPath[profile.path]);
  const chooseCourse = useLearnStore((s) => s.chooseCourse);
  const weeklyGoal = useLearnStore((s) => s.weeklyGoal);
  const setWeeklyGoal = useLearnStore((s) => s.setWeeklyGoal);
  const daily = useUserStore((s) => s.daily);
  const lastActive = useUserStore((s) => s.lastActive);
  const mistakeItems = useMistakesStore((s) => s.items);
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
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [locked, setLocked] = useState<{ prompt: LockedPrompt; about: string } | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  if (!course) {
    return (
      <Screen header={<AppHeader streak={streak} level={level} />}>
        <NoLessons label={pathInfo(profile.path).short} />
      </Screen>
    );
  }
  // A unit picked in another course (or one that went away) falls back to where the student is up to.
  const unit = picked && (picked === 'all' || course.units.some((u) => u.id === picked)) ? picked : currentUnitId(course, lessonIds);
  const today = dayKey();
  const step = nextStep(course, lessonIds, scores, daysAway(lastActive, today));
  const next = currentLesson(course, lessonIds);
  const ref = findLesson(profile.path, next?.id);
  const steps = questSteps(course, unit, lessonIds, scores);
  // New in the unit on screen: arrived since the student last looked, and not done yet.
  const unitLessons = course.units.find((u) => u.id === unit)?.lessons ?? course.units.flatMap((u) => u.lessons);
  const fresh = newLessonIds(
    unitLessons.filter((l) => !lessonIds.includes(l.id)).map((l) => l.id),
    { index: downloadIndex, seen: downloadSeen },
  );
  const freshSet = new Set(fresh);
  const freshTitles = unitLessons.filter((l) => freshSet.has(l.id)).map((l) => l.title);
  const freshSaved = fresh.every((id) => !!downloadSaved[id]);
  const needNet = unitLessons.filter((l) => !lessonIds.includes(l.id) && availability(l, { index: downloadIndex }) === 'online').length;
  const width = Math.min(screen, MAX_PATH);
  const tests = steps.filter((s): s is Extract<QuestStep, { kind: 'test' }> => s.kind === 'test');
  // One unit on screen ends in its boss stage; the whole-course path has a test per unit and no single boss.
  const boss = tests.length === 1 ? tests[0] : null;
  const layout = layoutQuest(steps, width, !!boss);
  const shownUnit = course.units.find((u) => u.id === unit);
  const testLine = shownUnit && unitComplete(shownUnit, lessonIds) ? (scores[unitScoreKey(shownUnit.id)] ? t('lx.testPassedLine') : t('lx.testOpenLine')) : shownUnit ? t('ln.testLocked') : null;
  const review = reviewSuggestions(course, lessonIds, scores, {
    dueCards: revision.due,
    mistakes: resolveMistakes(profile.path, mistakeItems).filter((m) => m.subject.id === course.subjectId).length,
  });
  const weekDone = lessonsThisWeek(daily, profile.path, today, weekStart(today));

  const openLesson = (id: string) => router.push({ pathname: '/lesson', params: { id } });
  const openTest = (unitId: string) => router.push({ pathname: '/quiz', params: { unit: unitId } });
  const upTo = ref ? { id: ref.lesson.id, number: ref.number, title: ref.lesson.title, minutes: ref.lesson.minutes } : null;
  const onStep = (s: QuestStep) => {
    if (s.kind === 'done' || s.kind === 'now' || s.kind === 'open') {
      haptic.tap();
      openLesson(s.lessonId);
    } else if (s.kind === 'test' && s.state !== 'locked') {
      haptic.tap();
      openTest(s.unitId);
    } else {
      // A locked step explains itself and, instead of leaving the student to scroll and find where they are, offers the lesson they are up to.
      haptic.warning();
      if (s.kind === 'chest') setLocked({ prompt: { ...lockedPrompt(t('lx.chestBody', { xp: s.xp, n: s.number }), upTo), title: t('lx.chestTitle') }, about: t('lx.chest') });
      else if (s.kind === 'locked') setLocked({ prompt: lockedPrompt(s.message, upTo), about: s.title });
      else if (s.kind === 'test') setLocked({ prompt: lockedPrompt(s.message, upTo), about: t('lx.unitTest') });
    }
  };
  const pickUnit = (id: string) => {
    haptic.select();
    setUnitsOpen(false);
    setPicked(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const pickCourse = (id: string) => {
    if (id === course.id) return;
    haptic.select();
    chooseCourse(profile.path, id);
    setPicked(null);
  };
  const openReview = (item: ReviewItem) => {
    haptic.tap();
    if (item.kind === 'cards') router.push('/revise');
    else if (item.kind === 'mistakes') router.push({ pathname: '/quiz', params: { mode: 'mistakes', subject: course.subjectId } });
    else router.push({ pathname: '/quiz', params: { lesson: item.lessonId } });
  };
  const nextLesson = step.kind === 'lesson' || step.kind === 'catchup' ? step.lesson : null;

  return (
    <Screen scrollRef={scrollRef}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14 }}>
        <LearnHeader course={course} unit={unit} onOpenUnits={() => setUnitsOpen(true)} />
        <CourseChips courses={courses} active={course.id} onPick={pickCourse} />
        <LessonsStatus online={online} lastError={lastError} needNet={needNet} onRetry={() => sync(true)} />
        <UpNextCard
          step={step}
          subject={course.subject}
          name={name}
          where={nextLesson ? availability(nextLesson, { index: downloadIndex }) : null}
          shownUnit={unit}
          carryOn={step.kind === 'test' && next ? { id: next.id, title: next.title } : null}
          onStart={(id) => {
            haptic.tap();
            openLesson(id);
          }}
          onTest={(id) => {
            haptic.tap();
            openTest(id);
          }}
          onShowUnit={pickUnit}
        />
        <NewLessonsCard titles={freshTitles} saved={freshSaved} onClose={() => markSeen(fresh)} />
        <LearnProgress course={course} unit={unit} doneIds={lessonIds} testLine={testLine} />
        <WeeklyGoalCard
          goal={weeklyGoal}
          done={weekDone}
          onPick={(n) => {
            haptic.select();
            setWeeklyGoal(n);
          }}
          onReminders={() => router.push('/settings/alerts')}
        />
        <T k="h3" accessibilityRole="header" style={{ marginTop: 4 }}>
          {shownUnit ? t('ln.pathTitle', { n: course.units.indexOf(shownUnit) + 1 }) : t('ln.pathAll')}
        </T>
      </View>

      <View style={{ marginTop: 4 }}>
        <QuestPath layout={layout} width={width} onStep={onStep} boss={boss} newIds={freshSet} />
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
        <ReviewCard items={review} onOpen={openReview} />
      </View>

      <UnitPickerSheet visible={unitsOpen} subject={course.subject} rows={unitRows(course, lessonIds)} selected={unit} onPick={pickUnit} onClose={() => setUnitsOpen(false)} />
      <LockedSheet
        prompt={locked?.prompt ?? null}
        about={locked?.about}
        progress={ref ? { done: ref.unit.lessons.filter((l) => lessonIds.includes(l.id)).length, total: ref.unit.lessons.length } : null}
        onGo={(id) => {
          setLocked(null);
          openLesson(id);
        }}
        onClose={() => setLocked(null)}
      />
    </Screen>
  );
}
