import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Platform, Pressable, useColorScheme, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { GlassSurface, useNativeGlass } from '@/components/ui/glass';
import { Text } from '@/components/ui/Text';
import { navCompact, setNavCompact } from './navChrome';

type IconName = keyof typeof Ionicons.glyphMap;

export interface PillNavItem {
  key: string;
  label: string;
  /** Outline icon, shown while the tab is idle. */
  icon: IconName;
  /** Filled icon, faded in while the tab is selected. */
  activeIcon: IconName;
}

export interface AnimatedPillNavigationProps {
  items: readonly PillNavItem[];
  currentIndex: number;
  /** Called with the tapped (or swiped-to) index. The caller decides whether that means navigating. */
  onItemSelected: (index: number) => void;
}

export const NAV_HEIGHT = 68;
/** Distance from the bottom edge of the screen to the pill: just above the home indicator, never touching the edge. */
/** Android phones sit the pill a little higher: their gesture / button bar is drawn right under it. */
const ANDROID_LIFT = 14;
export const navBottomOffset = (insetBottom: number) => Math.max(insetBottom - 14, 0) + 6 + (Platform.OS === 'android' ? ANDROID_LIFT : 0);

/** Narrow phones get a smaller side margin so every tab keeps a comfortable touch target. */
const sideMargin = (screen: number) => (screen < 360 ? 8 : 16);
const MAX_WIDTH = 420;
const PADDING = 8;
const BORDER = 1;
const ICON = 24;
const GAP = 6;
/** Room the longest label needs next to its icon, including padding. */
const LABEL_ROOM = 104;
const SPRING = { damping: 24, stiffness: 240, mass: 0.9 } as const;
const PRESS_SPRING = { damping: 14, stiffness: 320, mass: 0.7 } as const;

/**
 * How much more room the selected item gets than an unselected one (1 = the same). Wide screens give it
 * a modest share; narrow ones give it as much as the longest label needs.
 */
const extraFor = (width: number) => Math.min(1.8, Math.max(1, (LABEL_ROOM * 5 - width) / (width - LABEL_ROOM)));

/** Writes a shared value. A plain function so animation callbacks can set values without tripping the immutability lint. */
function setValue<T>(shared: { value: T }, next: T) {
  'worklet';
  shared.value = next;
}

const clamp = (v: number, lo: number, hi: number) => {
  'worklet';
  return Math.min(Math.max(v, lo), hi);
};

/** Widths of every item for a (fractional) selected index. The weights always add up to the same total, so the pill never resizes. */
function layoutFor(active: number, count: number, width: number, extra: number) {
  'worklet';
  const total = count + extra;
  const widths: number[] = [];
  for (let i = 0; i < count; i++) widths.push((width * (1 + extra * Math.max(0, 1 - Math.abs(active - i)))) / total);
  return widths;
}

function leftOf(widths: number[], index: number) {
  'worklet';
  let x = 0;
  for (let i = 0; i < index; i++) x += widths[i];
  return x;
}

/** 0 when `index` is idle, 1 when it is the selected tab, in between while the indicator travels. */
function bumpOf(active: number, index: number) {
  'worklet';
  return Math.max(0, 1 - Math.abs(active - index));
}

const PALETTE = {
  light: {
    edge: 'rgba(20,20,43,0.07)',
    indicator: 'rgba(61,90,254,0.14)',
    idle: '#444656',
    active: '#183ce6',
  },
  dark: {
    edge: 'rgba(0,0,0,0.4)',
    indicator: 'rgba(143,160,255,0.22)',
    idle: 'rgba(240,240,255,0.72)',
    active: '#c9d1ff',
  },
};

type Palette = (typeof PALETTE)['light'] | (typeof PALETTE)['dark'];

/** The selection capsule. It slides between items and morphs to the width of the item it is over. */
function ActiveIndicator({ active, count, width, extra, color }: { active: { value: number }; count: number; width: number; extra: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const a = clamp(active.value, 0, count - 1);
    const i = Math.min(Math.floor(a), count - 2);
    const f = a - i;
    const w = layoutFor(a, count, width, extra);
    // Between item i and i + 1 the capsule's left edge and width are blended, so it travels continuously.
    return { left: leftOf(w, i) + f * w[i], width: w[i] + f * (w[i + 1] - w[i]) };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, borderRadius: 26, backgroundColor: color }, style]} />;
}

/** Outline icon crossfading to a filled one, with a small lift while the tab is being selected. */
function IconAnimation({ item, index, count, active, width, extra, labelWidth, press, palette }: ItemProps & { labelWidth: { value: number }; press: { value: number } }) {
  const box = useAnimatedStyle(() => {
    const a = clamp(active.value, 0, count - 1);
    const b = bumpOf(a, index);
    const w = layoutFor(a, count, width, extra)[index];
    const centred = (w - ICON) / 2;
    const withLabel = (w - (ICON + GAP + labelWidth.value)) / 2;
    return {
      left: centred + (withLabel - centred) * b,
      // A soft arc: the icon rises a few pixels mid-travel and settles, scaled 5% while selected, and dips with the press.
      transform: [{ translateY: -3 * Math.sin(Math.PI * b) }, { scale: (1 + 0.05 * b) * press.value }],
    };
  });
  const idle = useAnimatedStyle(() => ({ opacity: 1 - bumpOf(active.value, index), transform: [{ rotate: `${-12 * bumpOf(active.value, index)}deg` }] }));
  const filled = useAnimatedStyle(() => ({ opacity: bumpOf(active.value, index), transform: [{ rotate: `${12 * (1 - bumpOf(active.value, index))}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: (NAV_HEIGHT - PADDING * 2 - BORDER * 2 - ICON) / 2, width: ICON, height: ICON }, box]}>
      <Animated.View style={[{ position: 'absolute' }, idle]}>
        <Ionicons name={item.icon} size={ICON} color={palette.idle} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute' }, filled]}>
        <Ionicons name={item.activeIcon} size={ICON} color={palette.active} />
      </Animated.View>
    </Animated.View>
  );
}

interface ItemProps {
  item: PillNavItem;
  index: number;
  count: number;
  active: { value: number };
  width: number;
  extra: number;
  palette: Palette;
}

function NavigationItem({ onPress, focused, ...props }: ItemProps & { focused: boolean; onPress: () => void }) {
  const { item, index, count, active, width, extra, palette } = props;
  const labelWidth = useSharedValue(0);
  const press = useSharedValue(1);

  const box = useAnimatedStyle(() => {
    const w = layoutFor(clamp(active.value, 0, count - 1), count, width, extra);
    return { left: leftOf(w, index), width: w[index] };
  });

  const labelStyle = useAnimatedStyle(() => {
    const a = clamp(active.value, 0, count - 1);
    const b = bumpOf(a, index);
    const w = layoutFor(a, count, width, extra)[index];
    const left = (w - (ICON + GAP + labelWidth.value)) / 2 + ICON + GAP;
    // Fades and slides in as the capsule arrives; fades out and slides back as it leaves.
    return { left, opacity: Math.max(0, b * 2 - 1), transform: [{ translateX: (1 - b) * -8 }] };
  });

  return (
    <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' }, box]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={item.label}
        onPressIn={() => setValue(press, withTiming(0.92, { duration: 90 }))}
        onPressOut={() => setValue(press, withSpring(1, PRESS_SPRING))}
        onPress={onPress}
        style={{ flex: 1 }}
      >
        <IconAnimation {...props} labelWidth={labelWidth} press={press} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: (NAV_HEIGHT - PADDING * 2 - BORDER * 2 - 18) / 2, width: 140 }, labelStyle]}>
          <Text
            variant="label-sm"
            weight="800"
            numberOfLines={1}
            onLayout={(e) => setValue(labelWidth, Math.ceil(e.nativeEvent.layout.width))}
            style={{ color: palette.active, letterSpacing: 0, alignSelf: 'flex-start' }}
          >
            {item.label}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const lightHaptic = () => Haptics.selectionAsync();

/**
 * A floating, pill-shaped tab bar: translucent glass, soft shadow, a selection capsule that slides to
 * the selected item and expands it to icon + label, outline icons that fill in, press feedback and a
 * swipe gesture along the pill that moves the capsule live under the finger. The pill keeps one
 * constant size while it animates and shrinks a little while the user scrolls down (see `navCompact`).
 */
export function AnimatedPillNavigation({ items, currentIndex, onItemSelected }: AnimatedPillNavigationProps) {
  const scheme = useColorScheme();
  const palette = scheme === 'dark' ? PALETTE.dark : PALETTE.light;
  const nativeGlass = useNativeGlass();
  // With Reduce Motion on, the capsule still moves to the selected tab, but in a short fade-like timing, not a spring, and the pill never shrinks.
  const reduceMotion = useReducedMotion();
  const settle = (to: number) => {
    'worklet';
    return reduceMotion ? withTiming(to, { duration: 120 }) : withSpring(to, SPRING);
  };
  const { width: screen } = useWindowDimensions();
  const pillWidth = Math.min(screen - sideMargin(screen) * 2, MAX_WIDTH);
  const trackWidth = pillWidth - (PADDING + BORDER) * 2;
  const extra = extraFor(trackWidth);
  const count = items.length;
  const cell = trackWidth / count;

  // `active` is the fractional index the capsule is at; `selected` is the committed tab the gesture falls back to.
  const active = useSharedValue(currentIndex);
  const selected = useSharedValue(currentIndex);
  const dragStart = useSharedValue(0);
  const dragIndex = useSharedValue(-1);

  // Follow the selected index, however it changed (a tap, a swipe, a deep link, a back action). Re-running is
  // harmless: a spring to the value it is already at does nothing, and it re-syncs after a theme change.
  useEffect(() => {
    setValue(selected, currentIndex);
    setValue(active, settle(currentIndex));
  }, [currentIndex, scheme, active, selected]); // eslint-disable-line react-hooks/exhaustive-deps -- `settle` only reads `reduceMotion`

  const compact = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] };
    const c = navCompact.value;
    // Native glass is never faded: opacity on glass flattens it (and 0 makes it vanish). It only shrinks.
    return { opacity: nativeGlass ? 1 : 1 - 0.15 * c, transform: [{ scale: 1 - 0.16 * c }, { translateY: 10 * c }] };
  });

  const select = (i: number) => {
    Haptics.selectionAsync();
    // The pill settles back to full size on a tap.
    setNavCompact(false);
    onItemSelected(i);
  };

  // Swiping along the pill scrubs the capsule continuously (it follows the finger, not the end of the swipe),
  // ticks lightly at each tab, and commits the nearest tab on release. Taps still go to the items.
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

  const track = (
    <View style={{ flex: 1 }}>
      <ActiveIndicator active={active} count={count} width={trackWidth} extra={extra} color={palette.indicator} />
      {items.map((item, i) => (
        <NavigationItem
          key={item.key}
          item={item}
          index={i}
          count={count}
          active={active}
          width={trackWidth}
          extra={extra}
          palette={palette}
          focused={currentIndex === i}
          onPress={() => select(i)}
        />
      ))}
    </View>
  );

  return (
    <GestureHandlerRootView style={{ alignSelf: 'center', width: pillWidth, height: NAV_HEIGHT }}>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[{ width: pillWidth, height: NAV_HEIGHT, borderRadius: 34 }, compact]}>
          {/* Apple's Liquid Glass on iOS 26+, a translucent blur (iOS < 26, Reduce Transparency) or surface (Android) elsewhere. */}
          <GlassSurface radius={34} elevated style={{ flex: 1, padding: PADDING }}>
            {/* On the fallback, a hairline just inside the border gives the surface its edge; native glass draws its own. */}
            {nativeGlass ? null : (
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 34, borderWidth: 0.5, borderColor: palette.edge }} />
            )}
            {track}
          </GlassSurface>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
