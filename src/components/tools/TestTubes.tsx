import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { toolInk } from './ToolKit';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export const TUBE_COLOURS = ['#FF4D6D', '#FF8F1F', '#0f8a4b', '#2f6fe0', '#7c4dff'];
const TUBE = 'M21 12v72a14 14 0 0 0 28 0V12';

function Tube({ index, result, fresh }: { index: number; result: boolean | undefined; /** Fills while the student watches. */ fresh: boolean }) {
  const c = toolInk();
  const calm = useReducedMotion();
  const full = result === true;
  const v = useSharedValue(full && (calm || !fresh) ? 1 : 0);
  const b = useSharedValue(0);
  useEffect(() => {
    if (!full) {
      v.value = 0;
      return;
    }
    if (calm || !fresh) {
      v.value = 1;
      return;
    }
    v.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) });
    b.value = 0;
    b.value = withDelay(350, withTiming(1, { duration: 1100, easing: Easing.linear }));
  }, [b, calm, fresh, full, v]);
  const liquid = useAnimatedProps(() => ({ y: 112 - 74 * v.value }));
  const b1 = useAnimatedProps(() => ({ cy: 86 - 46 * b.value, opacity: b.value > 0 && b.value < 1 ? 0.9 * (1 - b.value) + 0.1 : 0 }));
  const b2 = useAnimatedProps(() => ({ cy: 92 - 40 * b.value, opacity: b.value > 0.15 && b.value < 0.95 ? 0.85 : 0 }));
  const b3 = useAnimatedProps(() => ({ cy: 96 - 50 * b.value, opacity: b.value > 0.3 && b.value < 0.98 ? 0.8 : 0 }));
  const id = `tube${index}`;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 70 122">
      <Defs>
        <ClipPath id={id}>
          <Path d={`${TUBE}z`} />
        </ClipPath>
      </Defs>
      <Path d={`${TUBE}z`} fill={c.glassFill} />
      <G clipPath={`url(#${id})`}>
        <AnimatedRect animatedProps={liquid} x={20} width={30} height={80} fill={TUBE_COLOURS[index % TUBE_COLOURS.length]} />
        <AnimatedCircle animatedProps={b1} cx={29} r={3} fill="#ffffff" />
        <AnimatedCircle animatedProps={b2} cx={35} r={4} fill="#ffffff" />
        <AnimatedCircle animatedProps={b3} cx={41} r={3} fill="#ffffff" />
      </G>
      <Path d={`M16 12h38${TUBE}`} fill="none" stroke={c.glass} strokeWidth={4} strokeLinecap="round" />
      {result === false ? <Path d="M29 52l12 12M41 52l-12 12" stroke={c.no} strokeWidth={4.5} strokeLinecap="round" /> : null}
    </Svg>
  );
}

/** Five test tubes in a wooden rack: one fills for each right answer. */
export function TestTubes({ results, total, label, fresh = true }: { results: readonly boolean[]; total: number; label: string; fresh?: boolean }) {
  const c = toolInk();
  const { width } = useWindowDimensions();
  const W = Math.min(358, width - 32);
  const w = (W - 8) / total;
  const h = (w * 122) / 70;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: W, height: h, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 4 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ width: w, height: h }}>
          <Tube index={i} result={results[i]} fresh={fresh && i === results.length - 1} />
        </View>
      ))}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.034, height: 12, borderRadius: 6, backgroundColor: c.plank }} />
    </View>
  );
}
