import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { T } from '@/components/kit';
import type { Sky } from '@/rooms/scene';

import { Book, ROOM_ART, roomColours } from './art';
import { useGlide } from './glide';

const RIDGE = 'M0 128 C22 112 40 88 66 72 C96 54 128 46 163 46 C198 46 226 52 254 70 C282 88 304 112 326 122 L326 172 L0 172 Z';
const NEAR = 'M0 172 L0 150 C40 138 80 154 130 152 C190 150 250 136 326 150 L326 172Z';
const STARS = [[30, 40, 1.6], [62, 18, 1.2], [98, 34, 1.5], [140, 14, 1.2], [196, 24, 1.6], [232, 12, 1.2], [262, 40, 1.5], [300, 22, 1.3], [312, 62, 1.2], [16, 74, 1.2]] as const;

/** Bigger steps than this fade; the small ones of every second are simply taken. */
const FADE = { ms: 700, from: 0.04 };

function Layer({ opacity, children }: { opacity: number; children: ReactNode }) {
  const o = useGlide(opacity, FADE);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

const Fill = ({ colors, at }: { colors: readonly [string, string, ...string[]]; at?: readonly [number, number, ...number[]] }) => <LinearGradient colors={colors} locations={at} style={StyleSheet.absoluteFill} />;

const Ridge = memo(function Ridge({ colour }: { colour: string }) {
  return (
    <Svg width={326} height={172} viewBox="0 0 326 172" style={StyleSheet.absoluteFill}>
      <Path d={RIDGE} fill={colour} />
    </Svg>
  );
});

/** Everything in the sky that never changes, so a new second only moves the sun. */
const Stars = memo(function Stars() {
  return (
    <Svg width={326} height={172} viewBox="0 0 326 172">
      {STARS.map(([x, y, r]) => (
        <Circle key={x} cx={x} cy={y} r={r} fill="#fff" />
      ))}
    </Svg>
  );
});

function Orb({ arm, moon }: { arm: number; moon: boolean }) {
  return (
    <View style={{ position: 'absolute', left: 163, top: 187, width: 0, height: 0, transform: [{ rotate: `${arm}deg` }] }}>
      <View style={{ position: 'absolute', left: -26, top: -193, width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,236,170,0.28)' }} />
      <View style={{ position: 'absolute', left: -17, top: -184, width: 34, height: 34, borderRadius: 17, backgroundColor: moon ? '#FFE9A8' : '#FFD23F' }} />
      {moon ? (
        <>
          <View style={{ position: 'absolute', left: -7, top: -176, width: 9, height: 9, borderRadius: 5, backgroundColor: '#efd27c' }} />
          <View style={{ position: 'absolute', left: 4, top: -166, width: 6, height: 6, borderRadius: 3, backgroundColor: '#efd27c' }} />
        </>
      ) : null}
    </View>
  );
}

/** The cloud that drifts in front of the window while the phone has no signal, and off again when it is back. */
function Cloud({ on, night }: { on: boolean; night: boolean }) {
  const x = useGlide(on ? 0 : -320, { ms: 2400 });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 50, top: -6 }, style]}>
      <Svg width={226} height={104} viewBox="0 -20 226 104">
        <Path d="M34 80a28 28 0 0 1-2-55A42 42 0 0 1 110 16a34 34 0 0 1 58 10 28 28 0 0 1 26 54Z" fill={night ? '#b9b2e6' : '#fff'} />
        <Path d="M34 80a28 28 0 0 1-26-20c30 12 160 14 210 0a28 28 0 0 1-24 20Z" fill={night ? '#9a91d4' : '#dcd8f5'} />
      </Svg>
    </Animated.View>
  );
}

/** The window is the timer: the sun crosses it as the round passes, and the time stands on the mountain. */
export function RoomWindow({ sky, digits, sub, label, cloud = false, word = false }: { sky: Sky; digits: string; sub: string; label: string; cloud?: boolean; /** `digits` is a word ("Closed"), so it is drawn smaller. */ word?: boolean }) {
  const c = roomColours();
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label} style={{ position: 'absolute', left: 24, top: 6, width: 342, height: 188, borderWidth: 8, borderColor: c.frame, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, overflow: 'hidden', backgroundColor: '#62bdfb' }}>
      {/* The outside: cut at the glass, so the sun and the cloud pass behind the frame and not over it. */}
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderTopLeftRadius: 18, borderTopRightRadius: 18 }]}>
        <Fill colors={['#4fb2f8', '#c4e9ff']} />
        <Layer opacity={sky.gold}>
          <Fill colors={['#a5a6ff', '#ffd0b0', '#ffe3a3']} at={[0, 0.62, 1]} />
        </Layer>
        <Layer opacity={sky.dusk}>
          <Fill colors={['#3b2a92', '#f2849a']} />
        </Layer>
        <Layer opacity={sky.night}>
          <Fill colors={['#14124a', '#4334a8']} />
          <Stars />
        </Layer>
        <Layer opacity={sky.dawn}>
          <Fill colors={['#5a6fe0', '#ffc48f']} />
        </Layer>
        <Orb arm={sky.arm} moon={sky.moon} />
        <Cloud on={cloud} night={sky.moon} />
        <Ridge colour="#4033a6" />
        <Layer opacity={sky.ridge}>
          <Ridge colour="#241c6b" />
        </Layer>
        <Svg width={326} height={172} viewBox="0 0 326 172" style={StyleSheet.absoluteFill}>
          <Path d={NEAR} fill="#33288c" />
        </Svg>
      </View>
      <View style={{ position: 'absolute', left: 6, right: 6, top: 66, alignItems: 'center' }}>
        <T size={word ? 42 : 60} lh={62} w="900" color="#fff" maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit={word} style={{ fontVariant: ['tabular-nums'], letterSpacing: -1 }}>
          {digits}
        </T>
        <T size={15} lh={20} w="800" color="#fff" maxFontSizeMultiplier={1.1} numberOfLines={1} center style={{ marginTop: 3 }}>
          {sub}
        </T>
      </View>
    </View>
  );
}

function SillBook({ index, on, left, empty }: { index: number; on: boolean; left: number; empty: boolean }) {
  const drop = useGlide(on ? 0 : 1, { ms: 520 });
  const style = useAnimatedStyle(() => ({ opacity: 1 - drop.value, transform: [{ translateY: -54 * drop.value }] }));
  return (
    <>
      {empty ? <View style={{ position: 'absolute', left, bottom: 0, width: 13, height: 36, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)', borderRadius: 4 }} /> : null}
      <Animated.View style={[{ position: 'absolute', left, bottom: 0 }, style]}>
        <Book index={index} />
      </Animated.View>
    </>
  );
}

/** Ollie stretches three times when the break begins, and then rests: nothing on the screen goes on for ever. */
function SillOllie({ look, stretch }: { look: keyof typeof ROOM_ART; stretch: boolean }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!stretch || calm) return;
    const to = (value: number, duration: number) => withTiming(value, { duration, easing: Easing.inOut(Easing.quad) });
    v.value = 0;
    v.value = withDelay(1200, withRepeat(withSequence(to(-1, 900), to(1, 1100), to(1, 900), to(0, 900)), 3, false));
  }, [calm, stretch, v]);
  // Down a little first, then long and up, as in a real stretch.
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: v.value > 0 ? -3 * v.value : 0 }, { scaleX: 1 - 0.06 * v.value }, { scaleY: v.value > 0 ? 1 + 0.12 * v.value : 1 + 0.1 * v.value }] }));
  const art = ROOM_ART[look];
  return (
    <Animated.View style={[{ position: 'absolute', left: art.left, top: 191 + art.drop - art.height, transformOrigin: '50% 100%' }, style]}>
      <Image source={art.source} contentFit="contain" style={{ width: art.width, height: art.height }} accessible={false} />
    </Animated.View>
  );
}

/**
 * The window sill: Ollie, and one book for every round that is done (an empty place for each still to come). `preview` is the
 * set-up screen, where the books show how many rounds there will be.
 */
export function Sill({ books, rounds, ollie, stretch = false, preview = false }: { books: number; rounds: number; ollie: keyof typeof ROOM_ART | null; stretch?: boolean; preview?: boolean }) {
  const c = roomColours();
  const places = preview ? 6 : rounds;
  return (
    <>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 104, width: 390, height: 88 }}>
        {Array.from({ length: places }, (_, i) => (
          <SillBook key={i} index={i} on={preview ? i < rounds : i < books} left={preview ? 358 - (i + 1) * 14 : 354 - (places - i) * 14} empty={!preview} />
        ))}
      </View>
      <View style={{ position: 'absolute', left: 12, top: 191, width: 366, height: 13, borderRadius: 7, backgroundColor: c.sill, boxShadow: `0 4px 0 0 ${c.sillLip}` }} />
      {/* In front of the sill, because he sits on its edge. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0 }}>
        {ollie ? <SillOllie key={ollie} look={ollie} stretch={stretch} /> : null}
      </View>
    </>
  );
}
