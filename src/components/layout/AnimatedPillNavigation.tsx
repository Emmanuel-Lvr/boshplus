import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { kp } from '@/components/kit/palette';
import { GlassSurface, useNativeGlass } from '@/components/ui/glass';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { playEvent } from '@/lib/sounds';
import { navCompact, setNavCompact } from './navChrome';

export interface PillNavItem {
  key: string;
  label: string;
  /** Material Symbols name. Drawn outlined while the tab is idle and filled while it is selected. */
  icon: string;
  /** The tab's illustrated icon: a soft grey picture while idle, the colour one while selected (shown instead of `icon`). */
  art?: { idle: number; on: number };
}

/** The illustrated tab icons are drawn a little larger than a font icon: the picture keeps a margin around the drawing. */
const ART_SIZE = 28;

export interface AnimatedPillNavigationProps {
  items: readonly PillNavItem[];
  currentIndex: number;
  /** Called with the tapped (or swiped-to) index. The caller decides whether that means navigating. */
  onItemSelected: (index: number) => void;
}

/** The design's tab bar: a 64 px pill, 16 px from each side, holding five equal tabs 52 px tall. */
export const NAV_HEIGHT = 64;
const TAB_HEIGHT = 52;
/** Android phones sit the pill a little higher: their gesture / button bar is drawn right under it. */
const ANDROID_LIFT = 14;
/** Distance from the bottom edge of the screen to the pill: just above the home indicator, never touching the edge. */
export const navBottomOffset = (insetBottom: number) => Math.max(insetBottom - 14, 0) + 6 + (Platform.OS === 'android' ? ANDROID_LIFT : 0);

/** Narrow phones get a smaller side margin so every tab keeps a comfortable touch target. */
const sideMargin = (screen: number) => (screen < 360 ? 8 : 16);
const MAX_WIDTH = 420;
const PADDING = 6;
const BORDER = 1;
const SPRING = { damping: 24, stiffness: 240, mass: 0.9 } as const;
const PRESS_SPRING = { damping: 14, stiffness: 320, mass: 0.7 } as const;

/** Writes a shared value. A plain function so animation callbacks can set values without tripping the immutability lint. */
function setValue<T>(shared: { value: T }, next: T) {
  'worklet';
  shared.value = next;
}

const clamp = (v: number, lo: number, hi: number) => {
  'worklet';
  return Math.min(Math.max(v, lo), hi);
};

/** 0 when `index` is idle, 1 when it is the selected tab, in between while the capsule travels. */
function bumpOf(active: number, index: number) {
  'worklet';
  return Math.max(0, 1 - Math.abs(active - index));
}

interface ItemProps {
  item: PillNavItem;
  index: number;
  active: { value: number };
  cell: number;
  idle: string;
  on: string;
  focused: boolean;
  onPress: () => void;
}

/** One tab: its icon over its label. The outlined icon and grey label crossfade to the filled, tinted ones as the capsule arrives. */
function NavigationItem({ item, index, active, cell, idle, on, focused, onPress }: ItemProps) {
  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const idleStyle = useAnimatedStyle(() => ({ opacity: 1 - bumpOf(active.value, index) }));
  const onStyle = useAnimatedStyle(() => ({ opacity: bumpOf(active.value, index) }));
  const column = { alignItems: 'center', justifyContent: 'center', gap: 1 } as const;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.label}
      onPressIn={() => setValue(press, withTiming(0.92, { duration: 90 }))}
      onPressOut={() => setValue(press, withSpring(1, PRESS_SPRING))}
      onPress={onPress}
      style={{ width: cell, height: TAB_HEIGHT }}
    >
      <Animated.View style={[{ flex: 1 }, pressStyle]}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', inset: 0 }, column, idleStyle]}>
          {item.art ? (
            <Image source={item.art.idle} contentFit="contain" style={{ width: ART_SIZE, height: ART_SIZE }} accessible={false} accessibilityIgnoresInvertColors />
          ) : (
            <Icon name={item.icon} size={24} color={idle} />
          )}
          <Text variant="label-sm" weight="800" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0, color: idle }}>
            {item.label}
          </Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', inset: 0 }, column, onStyle]}>
          {item.art ? (
            <Image source={item.art.on} contentFit="contain" style={{ width: ART_SIZE, height: ART_SIZE }} accessible={false} accessibilityIgnoresInvertColors />
          ) : (
            <Icon name={item.icon} size={24} color={on} fill />
          )}
          <Text variant="label-sm" weight="800" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0, color: on }}>
            {item.label}
          </Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const lightHaptic = () => Haptics.selectionAsync();

/**
 * The floating tab bar: a glass pill with five equal tabs, each an icon over its label. A tinted capsule sits under the
 * selected tab and slides to the next one; swiping along the pill moves it live under the finger. The pill shrinks a
 * little while the user scrolls down (see `navCompact`).
 */
export function AnimatedPillNavigation({ items, currentIndex, onItemSelected }: AnimatedPillNavigationProps) {
  const p = kp();
  const nativeGlass = useNativeGlass();
  // With Reduce Motion on, the capsule still moves to the selected tab, but in a short fade-like timing, not a spring, and the pill never shrinks.
  const reduceMotion = useReducedMotion();
  const settle = (to: number) => {
    'worklet';
    return reduceMotion ? withTiming(to, { duration: 120 }) : withSpring(to, SPRING);
  };
  const { width: screen } = useWindowDimensions();
  const pillWidth = Math.min(screen - sideMargin(screen) * 2, MAX_WIDTH);
  const count = items.length;
  const cell = (pillWidth - (PADDING + BORDER) * 2) / count;

  // `active` is the fractional index the capsule is at; `selected` is the committed tab the gesture falls back to.
  const active = useSharedValue(currentIndex);
  const selected = useSharedValue(currentIndex);
  const dragStart = useSharedValue(0);
  const dragIndex = useSharedValue(-1);

  // Follow the selected index, however it changed (a tap, a swipe, a deep link, a back action).
  useEffect(() => {
    setValue(selected, currentIndex);
    setValue(active, settle(currentIndex));
  }, [currentIndex, active, selected]); // eslint-disable-line react-hooks/exhaustive-deps -- `settle` only reads `reduceMotion`

  const compact = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] };
    const c = navCompact.value;
    // Native glass is never faded: opacity on glass flattens it (and 0 makes it vanish). It only shrinks.
    return { opacity: nativeGlass ? 1 : 1 - 0.15 * c, transform: [{ scale: 1 - 0.16 * c }, { translateY: 10 * c }] };
  });
  const capsule = useAnimatedStyle(() => ({ transform: [{ translateX: clamp(active.value, 0, count - 1) * cell }] }));

  const select = (i: number) => {
    Haptics.selectionAsync();
    if (i !== currentIndex) playEvent('tab.change');
    // The pill settles back to full size on a tap.
    setNavCompact(false);
    onItemSelected(i);
  };

  // Swiping along the pill scrubs the capsule continuously, ticks lightly at each tab, and commits the nearest tab on release.
  const swipe = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-24, 24])
    .onStart(() => {
      setValue(dragStart, active.value);
      setValue(dragIndex, Math.round(active.value));
    })
    .onUpdate((e) => {
      const next = clamp(dragStart.value + e.translationX / cell, 0, count - 1);
      setValue(active, next);
      const nearest = Math.round(next);
      if (nearest !== dragIndex.value) {
        setValue(dragIndex, nearest);
        scheduleOnRN(lightHaptic);
      }
    })
    .onEnd((e) => {
      // A flick carries a little further than the finger did.
      const target = clamp(Math.round(active.value + e.velocityX / (cell * 14)), 0, count - 1);
      setValue(active, settle(target));
      if (target !== selected.value) scheduleOnRN(select, target);
    })
    .onFinalize((_e, success) => {
      if (!success) setValue(active, settle(selected.value));
    });

  return (
    <GestureHandlerRootView style={{ alignSelf: 'center', width: pillWidth, height: NAV_HEIGHT }}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[{ width: pillWidth, height: NAV_HEIGHT, borderRadius: 999 }, compact]}>
          {/* Apple's Liquid Glass on iOS 26+, a translucent blur (iOS < 26, Reduce Transparency) or surface (Android) elsewhere. */}
          <GlassSurface
            radius={NAV_HEIGHT / 2}
            elevated
            fallbackColor={p.glass}
            fallbackStyle={{ borderColor: p.glassLine, boxShadow: '0 10px 30px rgba(25,25,48,0.14)' }}
            style={{ flex: 1, paddingHorizontal: PADDING, justifyContent: 'center' }}
          >
            <View style={{ height: TAB_HEIGHT, flexDirection: 'row' }}>
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: cell, height: TAB_HEIGHT, borderRadius: 999, backgroundColor: p.tint }, capsule]} />
              {items.map((item, i) => (
                <NavigationItem key={item.key} item={item} index={i} active={active} cell={cell} idle={p.sub} on={p.onTint} focused={currentIndex === i} onPress={() => select(i)} />
              ))}
            </View>
          </GlassSurface>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
