import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { PathNode, nodeAnchorY, nodeOffsetX } from '@/components/game/PathNode';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { LockedSheet } from '@/components/learn/LockedSheet';
import { UnitPickerSheet } from '@/components/learn/UnitPickerSheet';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { courseStats, currentLesson, findLesson, getActiveCourse, type Course } from '@/content';
import { buildPath, currentUnitId, lockedPrompt, unitRows, type LockedPrompt, type PathItem } from '@/data/learn';
import { useAcademicProfile } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, game, isDark } from '@/theme';

/**
 * The Learn tab's one header: the subject, the unit on screen (tap it to switch units) and Search. It replaces the app
 * header plus the old subject banner, progress card and unit chips. The streak is left to Home, so long unit names fit.
 */
function LearnHeader({ course, unit, onOpenUnits }: { course: Course; unit: string; onOpenUnits: () => void }) {
  const router = useRouter();
  const art = subjectArt(course.subjectId);
  const picked = course.units.findIndex((u) => u.id === unit);
  const eyebrow = picked >= 0 ? `${course.subject} · Unit ${picked + 1} of ${course.units.length}` : `${course.subject} · ${course.units.length} units`;
  const title = picked >= 0 ? course.units[picked].title : 'Whole course';

  return (
    <View className="flex-1 flex-row items-center gap-space-sm">
      {art ? (
        <Image source={art} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
      ) : (
        <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: course.theme.accent, boxShadow: `0 3px 0 0 ${course.theme.edge}` }}>
          <Icon name={course.icon} size={24} color="#ffffff" />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change unit. ${eyebrow}, ${title}`}
        onPress={onOpenUnits}
        className="min-w-0 flex-1 justify-center"
        style={{ minHeight: 44 }}
      >
        <Text variant="label-sm" numberOfLines={1} className="uppercase text-on-surface-variant">
          {eyebrow}
        </Text>
        <View className="flex-row items-center gap-0.5">
          <Text variant="headline-sm" weight="800" numberOfLines={1} className="shrink">
            {title}
          </Text>
          <Icon name="expand_more" size={22} color={colors.primary} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => router.push('/search' as never)} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
        <Icon name="search" size={20} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

/** Progress for what is on screen: the unit's lessons, or the whole course on the course path. */
function UnitProgress({ course, unit, lessonIds, scores }: { course: Course; unit: string; lessonIds: string[]; scores: Parameters<typeof courseStats>[2] }) {
  const u = course.units.find((x) => x.id === unit);
  const stats = courseStats(course, lessonIds, scores);
  const done = u ? u.lessons.filter((l) => lessonIds.includes(l.id)).length : stats.done;
  const total = u ? u.lessons.length : stats.total;
  return (
    <View accessible accessibilityLabel={`${done} of ${total} lessons done`} className="flex-row items-center gap-2.5 px-gutter pb-space-sm">
      <View className="flex-1">
        <ProgressBar value={total ? (done / total) * 100 : 0} height={8} color={course.theme.accent} />
      </View>
      <Text variant="label-md" weight="800" className="text-on-surface-variant">
        {`${done} of ${total} lessons`}
      </Text>
    </View>
  );
}

/** Where the column of nodes starts inside the path (its `pt-space-lg`). */
const PATH_TOP = 24;

/** The winding path: nodes are measured, then a smooth trail is drawn through their centres. */
function LearnPath({ course, items, onItem, onCurrentY }: { course: Course; items: PathItem[]; onItem: (item: PathItem) => void; onCurrentY: (y: number | null) => void }) {
  const [width, setWidth] = useState(0);
  const [tops, setTops] = useState<Record<number, number>>({});
  const theme = course.theme;

  const onColumnLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onNodeLayout = (i: number) => (e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    setTops((t) => (t[i] === y ? t : { ...t, [i]: y }));
  };

  // Tells the screen where the current lesson's circle is, so it can offer a jump back to it once it scrolls away.
  const currentIndex = items.findIndex((it) => it.node.kind === 'current');
  const currentY = currentIndex >= 0 && tops[currentIndex] !== undefined ? PATH_TOP + tops[currentIndex] + nodeAnchorY(items[currentIndex].node) : null;
  useEffect(() => {
    onCurrentY(currentY);
  }, [currentY, onCurrentY]);

  const points: { x: number; y: number; kind: PathItem['node']['kind'] }[] = [];
  items.forEach(({ node }, i) => {
    if (tops[i] !== undefined) points.push({ x: width / 2 + nodeOffsetX(node), y: tops[i] + nodeAnchorY(node), kind: node.kind });
  });

  const curve = (pts: { x: number; y: number }[]) =>
    pts.reduce((d, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = pts[i - 1];
      const mid = (prev.y + p.y) / 2;
      return `${d} C ${prev.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`;
    }, '');

  // The trail is coloured up to the current lesson, or all the way if everything shown is finished.
  const currentIdx = points.findIndex((p) => p.kind === 'current');
  const lastDone = points.reduce((last, p, i) => (p.kind === 'done' ? i : last), -1);
  const doneUntil = currentIdx >= 0 ? currentIdx : lastDone;
  const done = doneUntil >= 0 ? points.slice(0, doneUntil + 1) : [];

  return (
    <View className="w-full max-w-md self-center px-gutter pb-32" style={{ paddingTop: PATH_TOP }}>
      <View className="items-center gap-10" onLayout={onColumnLayout}>
        {points.length === items.length && width > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Path d={curve(points)} fill="none" stroke={isDark() ? colors['outline-variant'] : '#d5d8e8'} strokeDasharray="2 1" strokeLinecap="round" strokeWidth={14} />
              {done.length > 1 ? <Path d={curve(done)} fill="none" stroke={theme.accent} strokeLinecap="round" strokeWidth={10} /> : null}
            </Svg>
          </View>
        ) : null}
        {items.map((item, i) => (
          <View key={`${item.node.kind}-${item.node.title}`} onLayout={onNodeLayout(i)} className="items-center" style={{ alignSelf: 'stretch' }}>
            <Reveal index={i} step={70}>
              <PathNode node={item.node} theme={theme} onPress={() => onItem(item)} />
            </Reveal>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Shown for a path whose lessons are not written yet: nothing from another path stands in for them. */
function NoLessons({ label }: { label: string }) {
  const router = useRouter();
  return (
    <View className="mx-gutter mt-space-lg items-center gap-2 rounded-3xl bg-surface-container-lowest p-space-lg" style={{ borderWidth: 2, borderColor: colors['surface-container-high'] }}>
      <Image source={images.thinking} contentFit="contain" style={{ width: 132, height: 143 }} accessibilityLabel="Ollie is thinking" />
      <Text variant="headline-sm">{label} lessons are on the way</Text>
      <Text variant="body-md" className="text-center text-on-surface-variant">
        We are still writing the {label} lesson path. In the meantime you can practise with exam-style papers and daily questions for your level.
      </Text>
      <View className="mt-2 w-full">
        <TactileButton label="Practise with papers" labelWeight="800" trailingIcon="arrow_forward" radius={12} onPress={() => router.push('/past-questions')} />
      </View>
    </View>
  );
}

/** Room taken at the top (header) and bottom (tab bar) of the screen, for deciding whether the current lesson is in view. */
const TOP_CHROME = 110;
const BOTTOM_CHROME = 120;

export default function LearnScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { streak, level, lessonIds, scores } = useProgress();
  const profile = useAcademicProfile();
  const course = getActiveCourse(profile.path, profile.subjects);
  // A unit chosen in Search arrives as a parameter and is shown first.
  const { unit: unitParam } = useLocalSearchParams<{ unit?: string }>();
  const [picked, setPicked] = useState<string | null>(unitParam ?? null);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [locked, setLocked] = useState<{ prompt: LockedPrompt; about: string } | null>(null);

  // Where the current lesson sits in the scroll content, and whether it is above, in or below the visible part.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const [pathTop, setPathTop] = useState(0);
  const [currentY, setCurrentY] = useState<number | null>(null);
  const [where, setWhere] = useState<'above' | 'visible' | 'below'>('visible');
  const place = useCallback(
    (y: number | null, top: number) => {
      if (y === null) return setWhere('visible');
      const at = top + y;
      const from = scrollY.current + insets.top + TOP_CHROME;
      const to = scrollY.current + height - insets.bottom - BOTTOM_CHROME;
      setWhere(at < from ? 'above' : at > to ? 'below' : 'visible');
    },
    [height, insets.top, insets.bottom],
  );
  const onCurrentY = useCallback(
    (y: number | null) => {
      setCurrentY(y);
      place(y, pathTop);
    },
    [place, pathTop],
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    place(currentY, pathTop);
  };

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

  const items = buildPath(course, unit, lessonIds, scores);
  const currentOnPath = items.some((it) => it.node.kind === 'current');

  const openLesson = (id: string) => router.push({ pathname: '/lesson', params: { id } });
  const onItem = (item: PathItem) => {
    const { action } = item;
    if (action.type === 'locked') haptic.warning();
    else haptic.tap();
    if (action.type === 'lesson') openLesson(action.lessonId);
    else if (action.type === 'unit-test') router.push({ pathname: '/quiz', params: { unit: action.unitId } });
    else {
      // A locked step explains itself and, instead of leaving the student to scroll and find where they are, offers the lesson they are up to.
      const prompt = lockedPrompt(action.message, ref ? { id: ref.lesson.id, number: ref.number, title: ref.lesson.title, minutes: ref.lesson.minutes } : null);
      setLocked({ prompt, about: item.node.title });
    }
  };

  const pickUnit = (id: string) => {
    haptic.select();
    setUnitsOpen(false);
    setPicked(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  // The one way back to the lesson the student is up to once it is out of sight: on another unit, or scrolled away.
  const jump = () => {
    haptic.tap();
    if (!currentOnPath) {
      setPicked(null);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } else if (currentY !== null) {
      scrollRef.current?.scrollTo({ y: Math.max(0, pathTop + currentY - height / 2 + 80), animated: true });
    }
  };
  const showJump = !!ref && (!currentOnPath || where !== 'visible');
  const jumpIcon = !currentOnPath ? 'my_location' : where === 'above' ? 'arrow_upward' : 'arrow_downward';

  return (
    <Screen
      header={<LearnHeader course={course} unit={unit} onOpenUnits={() => setUnitsOpen(true)} />}
      belowHeader={<UnitProgress course={course} unit={unit} lessonIds={lessonIds} scores={scores} />}
      scrollRef={scrollRef}
      onScroll={onScroll}
      overlay={
        showJump && ref ? (
          <View className="items-center" pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Jump to Lesson ${ref.number}, ${ref.lesson.title}`}
              onPress={jump}
              className="flex-row items-center gap-1.5 rounded-full bg-primary-container px-4"
              style={{ height: 44, boxShadow: `0 3px 0 0 ${game['blue-edge']}` }}
            >
              <Icon name={jumpIcon} size={18} color="#ffffff" />
              <Text variant="label-lg" weight="900" style={{ color: '#ffffff' }}>
                {`Jump to Lesson ${ref.number}`}
              </Text>
            </Pressable>
          </View>
        ) : undefined
      }
    >
      <View
        onLayout={(e) => {
          const top = Math.round(e.nativeEvent.layout.y);
          setPathTop(top);
          place(currentY, top);
        }}
      >
        {/* Keyed by unit so the measured node positions reset when the filter changes. */}
        <LearnPath key={unit} course={course} items={items} onItem={onItem} onCurrentY={onCurrentY} />
      </View>

      <UnitPickerSheet
        visible={unitsOpen}
        subject={course.subject}
        rows={unitRows(course, lessonIds)}
        selected={unit}
        onPick={pickUnit}
        onClose={() => setUnitsOpen(false)}
      />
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
