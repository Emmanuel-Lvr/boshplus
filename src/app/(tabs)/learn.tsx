import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { PathNode, nodeAnchorY, nodeOffsetX } from '@/components/game/PathNode';
import { AppHeader } from '@/components/layout/AppHeader';
import { GlassSurface } from '@/components/ui/glass';
import { Reveal } from '@/components/ui/motion';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { courseStats, currentLesson, findLesson, getActiveCourse, type Course } from '@/content';
import { useT } from '@/i18n';
import { buildPath, currentUnitId, lockedPrompt, type PathItem } from '@/data/learn';
import { useAcademicProfile } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass, inkOnSurface, isDark } from '@/theme';

function SubjectStrip({ course, unit, onUnit }: { course: Course; unit: string; onUnit: (id: string) => void }) {
  const { lessonIds, scores, totalXp } = useProgress();
  const router = useRouter();
  const t = useT();
  const stats = courseStats(course, lessonIds, scores);
  const theme = course.theme;
  const art = subjectArt(course.subjectId);
  const ink = inkOnSurface(theme.ink);
  const currentId = currentUnitId(course, lessonIds);
  const picked = course.units.findIndex((u) => u.id === unit);
  const chips = [{ id: 'all', label: 'All Worlds' }, ...course.units.map((u, i) => ({ id: u.id, label: `Unit ${i + 1}: ${u.short}`, current: u.id === currentId }))];

  return (
    <View className="px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: glass(0.95), boxShadow: '0 2px 12px rgba(24,60,230,0.06)' }}>
      <View className="mb-space-xs flex-row items-center gap-space-sm">
        {art ? (
          <Image source={art} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors />
        ) : (
          <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: theme.accent, boxShadow: `0 3px 0 0 ${theme.edge}` }}>
            <Icon name={course.icon} size={24} color="#ffffff" />
          </View>
        )}
        <View className="min-w-0 flex-1 gap-0.5">
          <View className="flex-row">
            <View className="shrink rounded-full px-2 py-0.5" style={{ backgroundColor: `${theme.accent}33` }}>
              <Text variant="label-sm" numberOfLines={1} className="uppercase tracking-wider" style={{ color: ink }}>
                {`${course.subject} · ${course.levelTag}`}
              </Text>
            </View>
          </View>
          <Text variant="headline-sm" weight="800" numberOfLines={1}>
            {picked >= 0 ? `Unit ${picked + 1}: ${course.units[picked].title}` : 'All Worlds'}
          </Text>
        </View>
        <View
          accessible
          accessibilityLabel={`${totalXp.toLocaleString('en-US')} XP in total`}
          className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1.5"
          style={{ borderWidth: 1.5, borderColor: colors['secondary-container'] }}
        >
          <Icon name="stars" size={18} color={colors.secondary} />
          <Text variant="stats-counter" weight="800" className="text-secondary" style={{ fontSize: 14, lineHeight: 18 }}>
            {totalXp.toLocaleString('en-US')}
          </Text>
        </View>
      </View>

      <View className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-sm" style={{ borderWidth: 1.5, borderColor: `${theme.accent}40` }}>
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.accent }} />
            <Text variant="label-sm" weight="800" numberOfLines={2} className="shrink uppercase text-on-surface-variant" style={{ letterSpacing: 0.4 }}>
              {picked >= 0 ? course.units[picked].blurb : `${course.subject}: ${stats.total} lessons across ${course.units.length} units`}
            </Text>
          </View>
          {picked >= 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('audio.listen')} onPress={() => router.push({ pathname: '/audio', params: { unit: course.units[picked].id } } as never)} className="flex-row items-center gap-1 rounded-full bg-primary px-2.5 py-1">
              <Icon name="headphones" size={14} color={colors['on-primary']} />
              <Text variant="label-md" weight="800" className="text-on-primary">
                {t('audio.listen')}
              </Text>
            </Pressable>
          ) : null}
          <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: `${theme.accent}26` }}>
            <Text variant="label-md" weight="800" style={{ color: ink }}>
              {`${stats.done}/${stats.total} Lessons (${stats.percent}%)`}
            </Text>
          </View>
        </View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: stats.percent }} className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container">
          {stats.percent > 0 ? (
            <LinearGradient colors={[theme.accent, colors['primary-container']]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: `${stats.percent}%`, borderRadius: 9999 }} />
          ) : null}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 8, paddingBottom: 2 }}>
        {chips.map((u) => {
          const active = unit === u.id;
          return (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptic.select();
                onUnit(u.id);
              }}
              className="flex-row items-center gap-1 rounded-full px-3.5 py-2"
              style={{ backgroundColor: active ? theme.accent : colors['surface-container'], boxShadow: `0 2px 0 0 ${active ? theme.edge : colors['outline-variant']}` }}
            >
              {active ? <Icon name="castle" size={16} color="#ffffff" /> : 'current' in u && u.current ? <Icon name="play_circle" size={15} color={ink} /> : null}
              <Text variant="body-sm" weight="700" style={{ color: active ? '#ffffff' : colors['on-surface-variant'] }}>
                {u.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Little scenery along the trail, one on alternate nodes, on the side the path has swung away from. */
const DECOR = [
  { icon: 'cloud', color: '#aebcff' },
  { icon: 'diamond', color: '#38bdf8' },
  { icon: 'star', color: '#f5b700' },
  { icon: 'auto_awesome', color: '#a78bfa' },
  { icon: 'cloud', color: '#aebcff' },
  { icon: 'trophy', color: '#f5b700' },
  { icon: 'star', color: '#f5b700' },
] as const;

/** The winding path: nodes are measured, then a smooth trail is drawn through their centres. */
function LearnPath({ course, items, onItem }: { course: Course; items: PathItem[]; onItem: (item: PathItem) => void }) {
  const [width, setWidth] = useState(0);
  const [tops, setTops] = useState<Record<number, number>>({});
  const theme = course.theme;

  const onColumnLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onNodeLayout = (i: number) => (e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    setTops((t) => (t[i] === y ? t : { ...t, [i]: y }));
  };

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
    <View className="w-full max-w-md self-center px-gutter pb-32 pt-space-lg">
      <View className="items-center gap-10" onLayout={onColumnLayout}>
        {points.length === items.length && width > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Path d={curve(points)} fill="none" stroke={isDark() ? colors['outline-variant'] : '#d5d8e8'} strokeDasharray="2 1" strokeLinecap="round" strokeWidth={14} />
              {done.length > 1 ? <Path d={curve(done)} fill="none" stroke={theme.accent} strokeLinecap="round" strokeWidth={10} /> : null}
            </Svg>
          </View>
        ) : null}
        {points.length === items.length && width > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {items.map(({ node }, i) =>
              i % 2 === 1 && tops[i] !== undefined ? (
                <View key={`decor-${i}`} accessibilityElementsHidden importantForAccessibility="no" style={{ position: 'absolute', top: tops[i] + 8, left: nodeOffsetX(node) > 0 ? 4 : undefined, right: nodeOffsetX(node) > 0 ? undefined : 4, opacity: 0.9 }}>
                  <Icon name={DECOR[(i >> 1) % DECOR.length].icon} size={26} color={DECOR[(i >> 1) % DECOR.length].color} />
                </View>
              ) : null,
            )}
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

export default function LearnScreen() {
  const router = useRouter();
  const { streak, level, lessonIds, scores } = useProgress();
  const profile = useAcademicProfile();
  const course = getActiveCourse(profile.path, profile.subjects);
  const [picked, setPicked] = useState<string | null>(null);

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
  const onItem = ({ action }: PathItem) => {
    if (action.type === 'locked') haptic.warning();
    else haptic.tap();
    if (action.type === 'lesson') router.push({ pathname: '/lesson', params: { id: action.lessonId } });
    else if (action.type === 'unit-test') router.push({ pathname: '/quiz', params: { unit: action.unitId } });
    else {
      // A locked step explains itself and, instead of leaving the student to scroll and find where they are, offers the lesson they are up to.
      const prompt = lockedPrompt(action.message, ref ? { id: ref.lesson.id, number: ref.number } : null);
      const goTo = prompt.goTo;
      Alert.alert(prompt.title, prompt.message, goTo ? [{ text: 'Not now', style: 'cancel' }, { text: goTo.label, onPress: () => router.push({ pathname: '/lesson', params: { id: goTo.lessonId } }) }] : undefined);
    }
  };

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      belowHeader={<SubjectStrip course={course} unit={unit} onUnit={setPicked} />}
      overlay={
        ref ? (
          <View className="px-gutter pb-space-xs" pointerEvents="box-none">
            {/* A quick-action panel floating over the path: Liquid Glass tinted with the course colour on iOS 26, the solid card elsewhere. */}
            <GlassSurface
              radius={16}
              tint={`${course.theme.accent}22`}
              fallbackColor={colors['surface-container-lowest']}
              fallbackStyle={{ borderWidth: 2, borderColor: `${course.theme.accent}55`, boxShadow: '0 10px 25px rgba(20,20,43,0.12)' }}
              style={{ width: '100%', maxWidth: 448, alignSelf: 'center', padding: 8 }}
            >
              <View className="flex-row items-center justify-between gap-space-sm">
                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Icon name="swords" size={16} color={inkOnSurface(course.theme.ink)} />
                    <Text variant="label-sm" weight="900" className="uppercase" style={{ color: inkOnSurface(course.theme.ink) }}>
                      Continue quest
                    </Text>
                  </View>
                  <Text variant="headline-sm" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
                    {`Lesson ${ref.number} — ${ref.lesson.title}`}
                  </Text>
                  <View className="flex-row items-center gap-1">
                    <Icon name="stars" size={14} color={colors.secondary} />
                    <Text variant="label-sm" weight="700" numberOfLines={1} className="shrink text-secondary" style={{ fontSize: 11, letterSpacing: 0 }}>
                      {`+${ref.lesson.xp} XP available · ~${ref.lesson.minutes} mins`}
                    </Text>
                  </View>
                </View>
                <TactileButton
                  label={`Play Lesson ${ref.number}`}
                  size="md"
                  fullWidth={false}
                  bgColor={course.theme.accent}
                  edgeColor={course.theme.edge}
                  trailingIcon="play_arrow"
                  labelWeight="800"
                  onPress={() => router.push({ pathname: '/lesson', params: { id: ref.lesson.id } })}
                />
              </View>
            </GlassSurface>
          </View>
        ) : undefined
      }
    >
      {/* Keyed by unit so the measured node positions reset when the filter changes. */}
      <LearnPath key={unit} course={course} items={items} onItem={onItem} />
    </Screen>
  );
}
