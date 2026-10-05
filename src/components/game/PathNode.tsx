import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Bounce, Ping, Pulse } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

export interface PathTheme {
  accent: string;
  edge: string;
  light: string;
  ink: string;
}

export type PathNodeData =
  | { kind: 'done'; title: string; size: number; dx: number; xp?: number; maxWidth: number; titleSize: number; stars?: number }
  | { kind: 'current'; title: string; subtitle: string; dx: number; progressLabel: string }
  | { kind: 'locked'; title: string; dx: number; note?: string; opacity: number }
  /** `open` can be started, `passed` was completed, `locked` needs the unit's lessons first. */
  | { kind: 'milestone'; title: string; tag: string; state?: 'locked' | 'open' | 'passed' };

/** Distance from the top of a node's wrapper to the centre of its circle — used to draw the trail through the nodes. */
export function nodeAnchorY(node: PathNodeData): number {
  switch (node.kind) {
    case 'done':
      return node.size / 2;
    case 'current':
      return 12 + 26 + 42; // pt-3 + "Start Here" pill + half the 84px button
    case 'locked':
      return 8 + 33; // pt-2 + half the 66px circle
    case 'milestone':
      return 8 + 40; // pt-2 + half the 80px tile
  }
}

export const nodeOffsetX = (node: PathNodeData) => ('dx' in node ? node.dx : 0);

const Stars = ({ size, count = 3 }: { size: number; count?: number }) => (
  <View pointerEvents="none" className="absolute left-0 right-0 items-center" style={{ top: size > 13 ? -12 : -10 }}>
    <View
      className="flex-row items-center gap-0.5 rounded-full bg-surface-container-lowest px-2 py-0.5"
      style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
    >
      {[0, 1, 2].map((i) => (
        <Icon key={i} name="star" size={size} color={i < count ? colors.secondary : colors['outline-variant']} />
      ))}
    </View>
  </View>
);

/** One stop on the learning path. Positioned by the parent via `dx` (px offset from centre). */
export function PathNode({ node, theme, onPress }: { node: PathNodeData; theme: PathTheme; onPress?: () => void }) {
  if (node.kind === 'done') {
    const inner = node.size === 72 ? 34 : 30;
    return (
      <View className="items-center" style={{ transform: [{ translateX: node.dx }] }}>
        <View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${node.title}, completed`} onPress={onPress}>
            {({ pressed }) => (
              <View
                className="items-center justify-center rounded-full p-1"
                style={{
                  width: node.size,
                  height: node.size,
                  backgroundColor: theme.accent,
                  transform: [{ translateY: pressed ? 4 : 0 }],
                  boxShadow: pressed ? undefined : `0 5px 0 0 ${theme.edge}`,
                }}
              >
                <View className="h-full w-full items-center justify-center rounded-full bg-surface-container-lowest">
                  <Icon name="check" size={inner} color={theme.edge} />
                </View>
              </View>
            )}
          </Pressable>
          <Stars size={node.size === 72 ? 14 : 13} count={node.stars} />
        </View>
        <View className="mt-2 items-center" style={{ maxWidth: node.maxWidth }}>
          <Text variant="headline-sm" weight="700" className="text-center" style={{ fontSize: node.titleSize, lineHeight: node.titleSize * 1.25 }}>
            {node.title}
          </Text>
          {node.xp ? (
            <View className="mt-0.5 rounded-full bg-secondary-fixed/50 px-2 py-0.5">
              <Text variant="label-sm" weight="800" className="text-secondary" style={{ fontSize: 11 }}>
                +{node.xp} XP
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (node.kind === 'current') {
    return (
      <View className="items-center pt-3" style={{ transform: [{ translateX: node.dx }] }}>
        <Bounce style={{ position: 'relative', top: -12, zIndex: 20 }}>
          <View
            className="flex-row items-center gap-1 rounded-full bg-secondary-container px-3 py-1"
            style={{ boxShadow: '0 3px 0 0 #cca025' }}
          >
            <Icon name="flag" size={16} color={colors['on-secondary-container']} />
            <Text variant="headline-sm" weight="900" className="uppercase tracking-wide text-on-secondary-container" style={{ fontSize: 12 }}>
              Start Here
            </Text>
          </View>
        </Bounce>
        <View>
          <Ping color={`${theme.accent}40`} style={{ position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: 9999 }} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${node.title}, start here`} onPress={onPress}>
            {({ pressed }) => (
              <View
                className="items-center justify-center rounded-full p-1.5"
                style={{
                  width: 84,
                  height: 84,
                  backgroundColor: theme.accent,
                  transform: [{ translateY: pressed ? 6 : 0 }],
                  boxShadow: pressed ? undefined : `0 6px 0 0 ${theme.edge}`,
                }}
              >
                <LinearGradient
                  colors={[theme.accent, '#7be6f8']}
                  start={{ x: 0, y: 1 }}
                  end={{ x: 1, y: 0 }}
                  style={{ flex: 1, width: '100%', borderRadius: 9999, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="play_arrow" size={38} color="#ffffff" />
                </LinearGradient>
              </View>
            )}
          </Pressable>
          <View
            className="absolute -right-5 -top-5 h-11 w-11 rounded-full bg-surface-container-lowest p-0.5"
            style={{ boxShadow: `0 4px 6px rgba(0,0,0,0.1), 0 0 0 2px ${theme.accent}` }}
          >
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%', borderRadius: 9999 }} />
          </View>
          <View pointerEvents="none" className="absolute items-center" style={{ bottom: -10, left: -40, right: -40 }}>
            <View
              className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-0.5"
              style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
            >
              <Pulse>
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.accent }} />
              </Pulse>
              <Text variant="label-sm" weight="800" style={{ fontSize: 10 }} numberOfLines={1}>
                {node.progressLabel}
              </Text>
            </View>
          </View>
        </View>
        <View className="mt-4 items-center" style={{ maxWidth: 170 }}>
          <Text variant="headline-sm" weight="900" className="text-center text-primary" style={{ fontSize: 14, lineHeight: 18 }}>
            {node.title}
          </Text>
          <Text variant="body-sm" weight="500" className="text-center text-on-surface-variant" style={{ fontSize: 12 }}>
            {node.subtitle}
          </Text>
        </View>
      </View>
    );
  }

  if (node.kind === 'locked') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${node.title}, locked`}
        onPress={onPress}
        className="items-center pt-2"
        style={{ transform: [{ translateX: node.dx }], opacity: node.opacity }}
      >
        <View
          className="items-center justify-center rounded-full bg-surface-container-high p-1"
          style={{ width: 66, height: 66, boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}
        >
          <View className="h-full w-full items-center justify-center rounded-full bg-surface-container-low">
            <Icon name="lock" size={26} color={colors.outline} />
          </View>
        </View>
        <View className="mt-2 items-center" style={{ maxWidth: 140 }}>
          <Text variant="headline-sm" weight="700" className="text-center text-outline" style={{ fontSize: 12, lineHeight: 15 }}>
            {node.title}
          </Text>
          {node.note ? (
            <Text variant="label-sm" weight="500" className="text-center text-outline" style={{ fontSize: 10, letterSpacing: 0 }}>
              {node.note}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  }

  const state = node.state ?? 'locked';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${node.title}, ${state}`} onPress={onPress} className="items-center pb-6 pt-2" style={{ opacity: state === 'locked' ? 0.85 : 1 }}>
      <View
        className="items-center justify-center rounded-2xl bg-secondary-container/30 p-2"
        style={{ width: 80, height: 80, boxShadow: '0 6px 0 0 #ddbe6b' }}
      >
        <LinearGradient
          colors={['#ffd666', '#f4bf32']}
          style={{ flex: 1, width: '100%', borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="inventory_2" size={36} color={colors['on-secondary-fixed']} />
          <View style={{ position: 'absolute', top: 4, right: 4 }}>
            <Icon name={state === 'locked' ? 'lock' : state === 'passed' ? 'check_circle' : 'play_circle'} size={16} color={colors['on-secondary-fixed-variant']} />
          </View>
        </LinearGradient>
      </View>
      <View className="mt-2.5 items-center" style={{ maxWidth: 190 }}>
        <View className="mb-0.5 rounded-full bg-secondary-fixed px-2 py-0.5">
          <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-secondary" style={{ fontSize: 10 }}>
            {node.tag}
          </Text>
        </View>
        <Text variant="headline-sm" weight="900" className="text-center" style={{ fontSize: 12, lineHeight: 15 }}>
          {node.title}
        </Text>
      </View>
    </Pressable>
  );
}
