import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Bar, Btn, Fab, IconBtn, KCard, KPill, Ms, Rise, T, kp } from '@/components/kit';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { LockedSheet } from '@/components/learn/LockedSheet';
import { NewLessonsCard } from '@/components/learn/NewLessonsCard';
import { layoutQuest, QuestPath } from '@/components/learn/QuestPath';
import { UnitPickerSheet } from '@/components/learn/UnitPickerSheet';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Icon } from '@/components/ui/Icon';
import { pathInfo } from '@/academic';
import { resolveSpecialtyId } from '@/academic/syllabus';
import { subjectArt } from '@/academic/subject-art';
import { courseStats, currentLesson, findLesson, getActiveCourse, unitScoreKey, type Course, type Score } from '@/content';
import { currentUnitId, lockedPrompt, questSteps, unitRows, type LockedPrompt, type QuestStep } from '@/data/learn';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { newLessonIds, syncLessons, useDownloadsStore } from '@/lessons/downloads';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress } from '@/store/user';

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

/** Progress for what is on screen: the unit's lessons (or the whole course), the XP they have paid, and what comes next. */
function UnitProgress({ course, unit, lessonIds, scores, current }: { course: Course; unit: string; lessonIds: string[]; scores: Record<string, Score>; current: number | null }) {
  const t = useT();
  const p = kp();
  const u = course.units.find((x) => x.id === unit);
  const shown = u ? u.lessons : course.units.flatMap((x) => x.lessons);
  const finished = shown.filter((l) => lessonIds.includes(l.id));
  const stats = courseStats(course, lessonIds, scores);
  const done = u ? finished.length : stats.done;
  const total = u ? shown.length : stats.total;
  const xp = finished.reduce((sum, l) => sum + l.xp, 0);
  // What comes next: the chest after the current lesson, or the unit test once every lesson here is done.
  const next =
    current !== null
      ? { icon: 'redeem', color: p.goldInk, text: t('lx.chestLine', { n: current }) }
      : u && total > 0 && done === total
        ? scores[unitScoreKey(u.id)]
          ? { icon: 'verified', color: p.mintInk, text: t('lx.testPassedLine') }
          : { icon: 'quiz', color: p.primary, text: t('lx.testOpenLine') }
        : null;
  return (
    <Rise>
      <KCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T k="b" w="800" style={{ flexShrink: 1 }}>
            {t('lx.lessons', { done, total })}
          </T>
          <KPill xp icon="bolt" label={t('lx.xpEarned', { xp })} />
        </View>
        <Bar thick value={total ? (done / total) * 100 : 0} accessibilityLabel={t('lx.lessonsDone', { done, total })} />
        {next ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ms name={next.icon} size={16} color={next.color} />
            <T k="sm" color={p.sub} style={{ flex: 1 }}>
              {next.text}
            </T>
          </View>
        ) : null}
      </KCard>
    </Rise>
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

/** Room taken at the top (status bar) and bottom (tab bar and the jump button) of the screen, for deciding whether the current lesson is in view. */
const TOP_CHROME = 24;
const BOTTOM_CHROME = 150;
/** Height the floating jump button covers above the tab bar (button + edge + gaps). */
const JUMP_ROOM = 80;
/** The path is drawn on the design's phone width and no wider than a large phone, so it stays a path on a tablet. */
const MAX_PATH = 448;

export default function LearnScreen() {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width: screen, height } = useWindowDimensions();
  const { streak, level, lessonIds, scores } = useProgress();
  const profile = useAcademicProfile();
  const language = useSettingsStore((s) => s.language);
  // Lessons approved after this app was built: the list is refreshed when Learn opens (at most every 30 minutes), and
  // `version` redraws the path when it changes.
  useDownloadsStore((s) => s.version);
  const downloadIndex = useDownloadsStore((s) => s.index);
  const downloadSeen = useDownloadsStore((s) => s.seen);
  const downloadSaved = useDownloadsStore((s) => s.saved);
  const markSeen = useDownloadsStore((s) => s.markSeen);
  useFocusEffect(
    useCallback(() => {
      void syncLessons({ path: profile.path, lang: language === 'fr' ? 'fr' : 'en', subjects: profile.subjects, specialty: resolveSpecialtyId(profile.path, profile.specialization) });
    }, [profile.path, profile.subjects, profile.specialization, language]),
  );
  const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
  // A unit chosen in Search arrives as a parameter and is shown first.
  const { unit: unitParam } = useLocalSearchParams<{ unit?: string }>();
  const [picked, setPicked] = useState<string | null>(unitParam ?? null);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [locked, setLocked] = useState<{ prompt: LockedPrompt; about: string } | null>(null);

  // Where the path starts in the scroll content, and whether the current lesson is above, in or below the visible part.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const [pathTop, setPathTop] = useState(0);
  const [where, setWhere] = useState<'above' | 'visible' | 'below'>('visible');

  if (!course) {
    return (
      <Screen header={<AppHeader streak={streak} level={level} />}>
        <NoLessons label={pathInfo(profile.path).short} />
      </Screen>
    );
  }

  const unit = picked ?? currentUnitId(course, lessonIds);
  const next = currentLesson(course, lessonIds);
  const ref = findLesson(profile.path, next?.id);

  const steps = questSteps(course, unit, lessonIds, scores);
  // New in the unit on screen: arrived since the student last looked, and not done yet.
  const unitLessons = course.units.find((u) => u.id === unit)?.lessons ?? [];
  const fresh = newLessonIds(
    unitLessons.filter((l) => !lessonIds.includes(l.id)).map((l) => l.id),
    { index: downloadIndex, seen: downloadSeen },
  );
  const freshSet = new Set(fresh);
  const freshTitles = unitLessons.filter((l) => freshSet.has(l.id)).map((l) => l.title);
  const freshSaved = fresh.every((id) => !!downloadSaved[id]);
  const width = Math.min(screen, MAX_PATH);
  const tests = steps.filter((s): s is Extract<QuestStep, { kind: 'test' }> => s.kind === 'test');
  // One unit on screen ends in its boss stage; the whole-course path has a test per unit and no single boss.
  const boss = tests.length === 1 ? tests[0] : null;
  const layout = layoutQuest(steps, width, !!boss);
  const currentY = layout.currentY;
  const currentOnPath = currentY !== null;

  const place = (y: number | null, top: number) => {
    if (y === null) return setWhere('visible');
    const at = top + y;
    const from = scrollY.current + insets.top + TOP_CHROME;
    const to = scrollY.current + height - insets.bottom - BOTTOM_CHROME;
    setWhere(at < from ? 'above' : at > to ? 'below' : 'visible');
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    place(currentY, pathTop);
  };

  const openLesson = (id: string) => router.push({ pathname: '/lesson', params: { id } });
  const upTo = ref ? { id: ref.lesson.id, number: ref.number, title: ref.lesson.title, minutes: ref.lesson.minutes } : null;
  const onStep = (step: QuestStep) => {
    if (step.kind === 'done' || step.kind === 'now') {
      haptic.tap();
      openLesson(step.lessonId);
    } else if (step.kind === 'test' && step.state !== 'locked') {
      haptic.tap();
      router.push({ pathname: '/quiz', params: { unit: step.unitId } });
    } else {
      // A locked step explains itself and, instead of leaving the student to scroll and find where they are, offers the lesson they are up to.
      haptic.warning();
      if (step.kind === 'chest') setLocked({ prompt: { ...lockedPrompt(t('lx.chestBody', { xp: step.xp, n: step.number }), upTo), title: t('lx.chestTitle') }, about: t('lx.chest') });
      else if (step.kind === 'locked') setLocked({ prompt: lockedPrompt(step.message, upTo), about: step.title });
      else if (step.kind === 'test') setLocked({ prompt: lockedPrompt(step.message, upTo), about: t('lx.unitTest') });
    }
  };

  const pickUnit = (id: string) => {
    haptic.select();
    setUnitsOpen(false);
    setPicked(id);
    setWhere('visible');
    scrollY.current = 0;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  // The one way to the lesson the student is up to: back from another unit, into view when scrolled away, and into the lesson when it is already in view.
  const jump = () => {
    haptic.tap();
    if (!ref) return;
    if (!currentOnPath) {
      setPicked(null);
      setWhere('visible');
      scrollY.current = 0;
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } else if (where !== 'visible' && currentY !== null) {
      scrollRef.current?.scrollTo({ y: Math.max(0, pathTop + currentY - height / 2 + 80), animated: true });
    } else {
      openLesson(ref.lesson.id);
    }
  };
  // In view, the button opens the lesson, so it shows "play" rather than an arrow pointing at nothing.
  const jumpIcon = !currentOnPath ? 'my_location' : where === 'below' ? 'keyboard_double_arrow_down' : where === 'above' ? 'keyboard_double_arrow_up' : 'play_arrow';

  return (
    <Screen
      scrollRef={scrollRef}
      onScroll={onScroll}
      // Room under the path for the floating jump button (56 tall, its 5 pt edge and 8 pt gaps), so the boss card at the
      // bottom can scroll clear of it instead of hiding behind it.
      bottomPad={ref ? JUMP_ROOM : 0}
      overlay={
        ref ? (
          <View pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingRight: 16 }}>
            <Fab icon={jumpIcon} label={t('lx.jump', { n: ref.number })} accessibilityLabel={`${t('lx.jump', { n: ref.number })}, ${ref.lesson.title}`} onPress={jump} style={{ marginBottom: 8 }} />
          </View>
        ) : undefined
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 14 }}>
        <LearnHeader course={course} unit={unit} onOpenUnits={() => setUnitsOpen(true)} />
        <NewLessonsCard titles={freshTitles} saved={freshSaved} onClose={() => markSeen(fresh)} />
        <UnitProgress course={course} unit={unit} lessonIds={lessonIds} scores={scores} current={currentOnPath && ref ? ref.number : null} />
      </View>

      <View
        style={{ marginTop: 14 }}
        onLayout={(e) => {
          const top = Math.round(e.nativeEvent.layout.y);
          setPathTop(top);
          place(currentY, top);
        }}
      >
        <QuestPath layout={layout} width={width} onStep={onStep} boss={boss} newIds={freshSet} />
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
