import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { Bounce, Ping, Pulse } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors, inkOnSurface } from '@/theme';

export interface PathTheme {
  accent: string;
  edge: string;
  light: string;
  ink: string;
}

export type PathNodeData =
  /** `caption` is the chip under the title: how the quiz went, or that the lesson's XP was claimed. */
  | { kind: 'done'; title: string; size: number; dx: number; caption?: string; maxWidth: number; titleSize: number; stars?: number }
  /** `bubble` is what Ollie says above the node; `questLabel` is the yellow chip, `progressLabel` the pill under the circle. */
  | { kind: 'current'; title: string; subtitle: string; dx: number; progressLabel: string; questLabel: string; bubble: string }
  | { kind: 'locked'; title: string; dx: number; note?: string; opacity: number }
  /** The boss stage at the end of a unit. `open` can be started, `passed` was completed, `locked` needs the unit's lessons first. */
  | { kind: 'milestone'; title: string; tag: string; loot?: string; state?: 'locked' | 'open' | 'passed' };

/** Room above a current node's circle for Ollie's bubble and the quest chip. They are drawn in it, not stacked in the layout, so the circle's position is exact. */
const CURRENT_RESERVE = 84;

/** The trail runs behind the nodes; text that sits on it gets a backing the colour of the screen so it stays readable. */
const Backing = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <View className={`items-center rounded-xl px-1.5 ${className}`} style={{ backgroundColor: colors.surface }}>
    {children}
  </View>
);

/** Distance from the top of a node's wrapper to the centre of its circle — used to draw the trail through the nodes. */
export function nodeAnchorY(node: PathNodeData): number {
  switch (node.kind) {
    case 'done':
      return node.size / 2;
    case 'current':
      return CURRENT_RESERVE + 42; // the room for the bubble and chip + half the 84px button
    case 'locked':
      return 8 + 33; // pt-2 + half the 66px circle
    case 'milestone':
      return 16 + 40; // pt-4 + half the 80px tile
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
          <Backing>
            <Text variant="headline-sm" weight="700" className="text-center" style={{ fontSize: node.titleSize, lineHeight: node.titleSize * 1.25 }}>
              {node.title}
            </Text>
          </Backing>
          {node.caption ? (
            <View className="mt-1 rounded-full" style={{ backgroundColor: colors.surface }}>
              <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: `${theme.accent}26` }}>
                <Text variant="label-sm" weight="800" style={{ fontSize: 11, color: inkOnSurface(theme.ink) }}>
                  {node.caption}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (node.kind === 'current') return <CurrentNode node={node} theme={theme} onPress={onPress} />;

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
        <View className="mt-2 items-center" style={{ maxWidth: 160 }}>
          <Backing>
            <Text variant="headline-sm" weight="700" className="text-center text-outline" style={{ fontSize: 12, lineHeight: 15 }}>
              {node.title}
            </Text>
          </Backing>
          {node.note ? (
            <View className="mt-1 flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
              <Icon name="lock" size={11} color={colors.outline} />
              <Text variant="label-sm" weight="700" className="text-center text-outline" style={{ fontSize: 10, letterSpacing: 0 }}>
                {node.note}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  }

  const state = node.state ?? 'locked';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${node.title}, boss stage, ${state}`} onPress={onPress} className="items-center pb-6 pt-4" style={{ opacity: state === 'locked' ? 0.9 : 1 }}>
      <View>
        <View
          className="items-center justify-center rounded-2xl bg-secondary-container/30 p-2"
          style={{ width: 80, height: 80, boxShadow: '0 6px 0 0 #ddbe6b' }}
        >
          <LinearGradient
            colors={['#ffd666', '#f4bf32']}
            style={{ flex: 1, width: '100%', borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
          >
            <Image source={images.boss} contentFit="contain" style={{ width: 62, height: 56 }} accessibilityLabel="Professor Ollie, boss stage" />
            <View style={{ position: 'absolute', bottom: 4, right: 4 }}>
              <Icon name={state === 'locked' ? 'lock' : state === 'passed' ? 'check_circle' : 'play_circle'} size={16} color={colors['on-secondary-fixed-variant']} />
            </View>
          </LinearGradient>
        </View>
        {/* The boss label sits on the tile's top edge, so it adds nothing to the node's height. */}
        <View pointerEvents="none" className="absolute items-center" style={{ top: -14, left: -40, right: -40 }}>
          <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: '#fdc73a', boxShadow: '0 2px 0 0 #cca025' }}>
            <Icon name="crown" size={13} color="#3a2b00" />
            <Text variant="label-sm" weight="900" numberOfLines={1} className="uppercase" style={{ fontSize: 10, color: '#3a2b00' }}>
              Boss stage
            </Text>
          </View>
        </View>
      </View>
      <View className="mt-3 items-center rounded-xl px-2 py-1" style={{ maxWidth: 220, backgroundColor: colors.surface }}>
        <View className="mb-0.5 rounded-full bg-secondary-fixed px-2 py-0.5">
          <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-secondary" style={{ fontSize: 10 }}>
            {node.tag}
          </Text>
        </View>
        <Text variant="headline-sm" weight="900" className="text-center" style={{ fontSize: 13, lineHeight: 17 }}>
          {node.title}
        </Text>
        {node.loot ? (
          <Text variant="label-sm" weight="600" className="text-center text-on-surface-variant" style={{ fontSize: 11, letterSpacing: 0 }}>
            {node.loot}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The lesson the student is up to: Ollie's bubble, the quest chip, the big play button and the lesson's name. */
function CurrentNode({ node, theme, onPress }: { node: Extract<PathNodeData, { kind: 'current' }>; theme: PathTheme; onPress?: () => void }) {
  const { width } = useWindowDimensions();
  // The bubble is centred on the node, which sits off-centre on the winding path: keep it inside the screen.
  const bubbleMax = Math.max(160, width - 2 * Math.abs(node.dx) - 28);
  return (
    <View className="items-center" style={{ paddingTop: CURRENT_RESERVE, transform: [{ translateX: node.dx }] }}>
      <View pointerEvents="none" className="absolute items-center justify-end" style={{ top: 0, height: CURRENT_RESERVE, left: -150, right: -150, paddingBottom: 12 }}>
        <View
          className="flex-row items-center gap-1.5 rounded-2xl bg-surface-container-lowest px-3 py-1.5"
          style={{ maxWidth: bubbleMax, borderWidth: 1.5, borderColor: `${theme.accent}66`, boxShadow: '0 2px 6px rgba(0,0,0,0.08)' }}
        >
          <Icon name="owl" size={18} color={colors.primary} />
          <Text variant="label-md" weight="900" className="text-primary">
            Ollie:
          </Text>
          <Text variant="label-md" weight="800" numberOfLines={2} className="shrink">
            {`“${node.bubble}”`}
          </Text>
        </View>
        <Bounce style={{ marginTop: 6 }}>
          <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1.5" style={{ boxShadow: '0 3px 0 0 #cca025' }}>
            <Icon name="swords" size={16} color={colors['on-secondary-container']} />
            <Text variant="label-md" weight="900" className="uppercase tracking-wide text-on-secondary-container">
              {node.questLabel}
            </Text>
          </View>
        </Bounce>
      </View>
      <View>
        <Ping color={`${theme.accent}40`} style={{ position: 'absolute', top: -8, left: -8, right: -8, bottom: -8, borderRadius: 9999 }} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${node.title}, current quest. ${node.progressLabel}`} onPress={onPress}>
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
      </View>
      <View className="mt-3 items-center gap-1" style={{ maxWidth: 190 }}>
        <View className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-0.5" style={{ borderWidth: 1.5, borderColor: `${theme.accent}80` }}>
          <Pulse>
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.accent }} />
          </Pulse>
          <Text variant="label-sm" weight="800" style={{ fontSize: 11, color: inkOnSurface(theme.ink) }} numberOfLines={1}>
            {node.progressLabel}
          </Text>
        </View>
        <Backing className="py-0.5">
          <Text variant="headline-sm" weight="900" className="text-center text-primary" style={{ fontSize: 15, lineHeight: 19 }}>
            {node.title}
          </Text>
          <Text variant="body-sm" weight="500" className="text-center text-on-surface-variant" style={{ fontSize: 12 }}>
            {node.subtitle}
          </Text>
        </Backing>
      </View>
    </View>
  );
}
