import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { PathNode, nodeAnchorY, nodeOffsetX } from '@/components/game/PathNode';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { courseStats, currentLesson, findLesson, getActiveCourse, type Course } from '@/content';
import { buildPath, currentUnitId, type PathItem } from '@/data/learn';
import { useAcademicProfile } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass, inkOnSurface, isDark, shadowSm } from '@/theme';

function SubjectStrip({ course, unit, onUnit }: { course: Course; unit: string; onUnit: (id: string) => void }) {
  const { lessonIds, scores } = useProgress();
  const stats = courseStats(course, lessonIds, scores);
  const theme = course.theme;
  const currentId = currentUnitId(course, lessonIds);
  const chips = [{ id: 'all', label: 'All Units' }, ...course.units.map((u, i) => ({ id: u.id, label: `Unit ${i + 1}: ${u.short}`, current: u.id === currentId }))];

  return (
    <View className="px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: glass(0.95), boxShadow: '0 2px 12px rgba(24,60,230,0.06)' }}>
      <View className="mb-space-xs flex-row items-center justify-between gap-space-sm">
        <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
          <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${theme.accent}26` }}>
            <Icon name={course.icon} size={22} color={inkOnSurface(theme.ink)} />
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row">
              <View className="rounded-full px-1.5 py-0.5" style={{ backgroundColor: `${theme.accent}33` }}>
                <Text variant="label-sm" className="uppercase tracking-wider" style={{ color: inkOnSurface(theme.ink) }}>
                  {course.levelTag}
                </Text>
              </View>
            </View>
            <Text variant="headline-sm" numberOfLines={1}>
              {course.subject}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-1 rounded-xl bg-surface-container px-2 py-1">
          <Icon name="verified" size={18} color={colors.secondary} />
          <Text variant="stats-counter" style={{ fontSize: 12, lineHeight: 16 }}>
            {stats.avg === null ? '— Avg' : `${stats.avg}% Avg`}
          </Text>
        </View>
      </View>

      <View className="rounded-xl bg-surface-container-lowest p-space-xs" style={{ boxShadow: shadowSm }}>
        <View className="mb-1.5 flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            <Icon name="checklist" size={16} color={inkOnSurface(theme.ink)} />
            <Text variant="label-md" className="text-on-surface-variant">
              {stats.done}/{stats.total} Lessons ({stats.percent}%)
            </Text>
          </View>
          <View className="flex-row items-center gap-0.5">
            <Icon name="stars" size={16} color={colors.secondary} />
            <Text variant="label-md" className="text-secondary">
              {stats.xp.toLocaleString('en-US')} XP
            </Text>
          </View>
        </View>
        <View className="h-3 w-full overflow-hidden rounded-full bg-surface-container">
          {stats.percent > 0 ? (
            <View className="h-full rounded-full" style={{ width: `${stats.percent}%`, backgroundColor: theme.accent, boxShadow: `0 2px 4px ${theme.accent}66` }}>
              <View className="h-1 w-full rounded-full bg-white/40" />
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingTop: 4, paddingBottom: 2 }}>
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
              className="flex-row items-center gap-1 rounded-full px-3 py-1.5"
              style={{ backgroundColor: active ? theme.accent : colors['surface-container'], boxShadow: active ? `0 2px 0 0 ${theme.edge}` : undefined }}
            >
              {'current' in u && u.current ? <Icon name="play_circle" size={15} color={active ? '#ffffff' : theme.ink} /> : null}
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
    <View className="w-full max-w-md self-center px-gutter pb-32 pt-space-md">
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
            <PathNode node={item.node} theme={theme} onPress={() => onItem(item)} />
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
        We are still writing the {label} lesson path. In the meantime you can practise with past papers and daily questions for your level.
      </Text>
      <View className="mt-2 w-full">
        <TactileButton label="Practise past papers" labelWeight="800" trailingIcon="arrow_forward" radius={12} onPress={() => router.push('/past-questions')} />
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
    else Alert.alert('Not unlocked yet', action.message);
  };

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      belowHeader={<SubjectStrip course={course} unit={unit} onUnit={setPicked} />}
      overlay={
        ref ? (
          <View className="px-gutter pb-space-xs" pointerEvents="box-none">
            <View className="w-full max-w-md gap-space-sm self-center rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: '0 10px 25px rgba(20,20,43,0.12)' }}>
              <View className="flex-row items-center justify-between gap-space-sm">
                <View className="min-w-0 flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Icon name="school" size={16} color={course.theme.ink} />
                    <Text variant="label-sm" weight="700" style={{ color: course.theme.ink }}>
                      NEXT UP • {ref.unit.short.toUpperCase()}
                    </Text>
                  </View>
                  <Text variant="headline-sm" weight="800" numberOfLines={1} style={{ fontSize: 14, lineHeight: 20 }}>
                    {ref.lesson.title}
                  </Text>
                  <View className="flex-row items-center gap-0.5">
                    <Icon name="stars" size={13} color={colors.secondary} />
                    <Text variant="label-sm" weight="700" className="text-secondary" style={{ fontSize: 11 }}>
                      +{ref.lesson.xp} XP available
                    </Text>
                  </View>
                </View>
                <TactileButton
                  label={`Jump to Lesson ${ref.number}`}
                  size="md"
                  fullWidth={false}
                  bgColor={course.theme.accent}
                  edgeColor={course.theme.edge}
                  trailingIcon="arrow_forward"
                  labelWeight="700"
                  onPress={() => router.push({ pathname: '/lesson', params: { id: ref.lesson.id } })}
                />
              </View>
            </View>
          </View>
        ) : undefined
      }
    >
      {/* Keyed by unit so the measured node positions reset when the filter changes. */}
      <LearnPath key={unit} course={course} items={items} onItem={onItem} />
    </Screen>
  );
}
