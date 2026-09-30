import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PathNode, nodeAnchorY, nodeOffsetX, type PathNodeData } from '@/components/game/PathNode';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { csTheme, learnSubject, pathNodes } from '@/data/learn';
import { useUserStore } from '@/store/user';
import { colors, shadowSm } from '@/theme';

function SubjectStrip() {
  const router = useRouter();
  const [unit, setUnit] = useState('u2');
  const s = learnSubject;

  return (
    <View
      className="px-gutter pb-space-sm pt-space-xs"
      style={{ backgroundColor: 'rgba(252,248,255,0.95)', boxShadow: '0 2px 12px rgba(24,60,230,0.06)' }}
    >
      <View className="mb-space-xs flex-row items-center justify-between gap-space-sm">
        <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container"
          >
            <Icon name="arrow_back_ios_new" size={20} color={colors.primary} />
          </Pressable>
          <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${csTheme.accent}26` }}>
            <Icon name="terminal" size={22} color={csTheme.ink} />
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row">
              <View className="rounded-full px-1.5 py-0.5" style={{ backgroundColor: `${csTheme.accent}33` }}>
                <Text variant="label-sm" className="uppercase tracking-wider" style={{ color: csTheme.ink }}>
                  {s.levelTag}
                </Text>
              </View>
            </View>
            <Text variant="headline-sm" numberOfLines={1}>
              {s.name}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-1 rounded-xl bg-surface-container px-2 py-1">
          <Icon name="verified" size={18} color={colors.secondary} />
          <Text variant="stats-counter" style={{ fontSize: 12, lineHeight: 16 }}>
            {s.avg}
          </Text>
        </View>
      </View>

      <View className="rounded-xl bg-surface-container-lowest p-space-xs" style={{ boxShadow: shadowSm }}>
        <View className="mb-1.5 flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            <Icon name="checklist" size={16} color={csTheme.ink} />
            <Text variant="label-md" className="text-on-surface-variant">
              {s.lessonsDone}/{s.lessonsTotal} Lessons ({s.lessonsPercent}%)
            </Text>
          </View>
          <View className="flex-row items-center gap-0.5">
            <Icon name="stars" size={16} color={colors.secondary} />
            <Text variant="label-md" className="text-secondary">
              {s.xp.toLocaleString('en-US')} XP
            </Text>
          </View>
        </View>
        <View className="h-3 w-full overflow-hidden rounded-full bg-surface-container">
          <View
            className="h-full rounded-full"
            style={{ width: `${s.lessonsPercent}%`, backgroundColor: csTheme.accent, boxShadow: '0 2px 4px rgba(25,198,230,0.4)' }}
          >
            <View className="h-1 w-full rounded-full bg-white/40" />
          </View>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingTop: 4, paddingBottom: 2 }}>
        {s.units.map((u) => {
          const active = unit === u.id;
          return (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setUnit(u.id)}
              className="flex-row items-center gap-1 rounded-full px-3 py-1.5"
              style={{
                backgroundColor: active ? csTheme.accent : colors['surface-container'],
                boxShadow: active ? `0 2px 0 0 ${csTheme.edge}` : undefined,
              }}
            >
              {u.current ? <Icon name="play_circle" size={15} color="#ffffff" /> : null}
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
function LearnPath({ onNodePress }: { onNodePress: () => void }) {
  const [width, setWidth] = useState(0);
  const [tops, setTops] = useState<Record<number, number>>({});

  const onColumnLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onNodeLayout = (i: number) => (e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    setTops((t) => (t[i] === y ? t : { ...t, [i]: y }));
  };

  const points: { x: number; y: number; kind: PathNodeData['kind'] }[] = [];
  pathNodes.forEach((n, i) => {
    if (tops[i] !== undefined) points.push({ x: width / 2 + nodeOffsetX(n), y: tops[i] + nodeAnchorY(n), kind: n.kind });
  });

  const curve = (pts: { x: number; y: number }[]) =>
    pts.reduce((d, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = pts[i - 1];
      const mid = (prev.y + p.y) / 2;
      return `${d} C ${prev.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`;
    }, '');

  const currentIdx = points.findIndex((p) => p.kind === 'current');
  const done = currentIdx >= 0 ? points.slice(0, currentIdx + 1) : [];

  return (
    <View className="w-full max-w-md self-center px-gutter pb-32 pt-space-md">
      <View className="items-center gap-10" onLayout={onColumnLayout}>
        {points.length === pathNodes.length && width > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Path d={curve(points)} fill="none" stroke="#d5d8e8" strokeDasharray="2 1" strokeLinecap="round" strokeWidth={14} />
              {done.length > 1 ? <Path d={curve(done)} fill="none" stroke={csTheme.accent} strokeLinecap="round" strokeWidth={10} /> : null}
            </Svg>
          </View>
        ) : null}
        {pathNodes.map((node, i) => (
          <View key={i} onLayout={onNodeLayout(i)} className="items-center" style={{ alignSelf: 'stretch' }}>
            <PathNode node={node} theme={csTheme} onPress={onNodePress} />
          </View>
        ))}
      </View>
    </View>
  );
}

export default function LearnScreen() {
  const router = useRouter();
  const { streak, level } = useUserStore();
  const { nextUp } = learnSubject;

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      belowHeader={<SubjectStrip />}
      overlay={
        <View className="px-gutter pb-space-xs" pointerEvents="box-none">
          <View
            className="w-full max-w-md gap-space-sm self-center rounded-2xl bg-surface-container-lowest p-space-sm"
            style={{ boxShadow: '0 10px 25px rgba(20,20,43,0.12)' }}
          >
            <View className="flex-row items-center justify-between gap-space-sm">
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-1.5">
                  <Icon name="school" size={16} color={csTheme.ink} />
                  <Text variant="label-sm" weight="700" style={{ color: csTheme.ink }}>
                    NEXT UP • {nextUp.unit}
                  </Text>
                </View>
                <Text variant="headline-sm" weight="800" numberOfLines={1} style={{ fontSize: 14, lineHeight: 20 }}>
                  {nextUp.title}
                </Text>
                <View className="flex-row items-center gap-0.5">
                  <Icon name="stars" size={13} color={colors.secondary} />
                  <Text variant="label-sm" weight="700" className="text-secondary" style={{ fontSize: 11 }}>
                    +{nextUp.xp} XP available
                  </Text>
                </View>
              </View>
              <TactileButton
                label={`Jump to Lesson ${nextUp.lesson}`}
                size="md"
                fullWidth={false}
                bgColor={csTheme.accent}
                edgeColor={csTheme.edge}
                trailingIcon="arrow_forward"
                labelWeight="700"
                onPress={() => router.push('/lesson')}
              />
            </View>
          </View>
        </View>
      }
    >
      <LearnPath onNodePress={() => router.push('/lesson')} />
    </Screen>
  );
}
