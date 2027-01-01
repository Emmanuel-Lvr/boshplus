import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const COINS = [
  [-34, -44],
  [-14, -62],
  [8, -54],
  [26, -66],
  [42, -40],
  [2, -76],
] as const;

function Coin({ at, x, y, index, k }: { at: SharedValue<number>; x: number; y: number; index: number; k: number }) {
  const anim = useAnimatedStyle(() => {
    const v = Math.max(0, Math.min(1, (at.value * 1.3 - index * 0.05) / 1));
    return { opacity: v <= 0 || v >= 1 ? 0 : v < 0.15 ? v / 0.15 : 1 - (v - 0.15) / 0.85, transform: [{ translateX: x * v * k }, { translateY: y * v * k }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: 42 * k + 9 * (k - 1), top: 30 * k, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFC93C', borderWidth: 3, borderColor: '#d9a313' }, anim]} />;
}

/** The quest chest: shut, rocking when it can be opened, then its lid up and coins flying out. */
export function QuestChest({ state, size = 104 }: { state: 'shut' | 'ready' | 'open'; size?: number }) {
  // Drawn at its real size, never scaled: a scaled drawing goes blurry on iPhone.
  const k = size / 104;
  const w = 96 * k;
  const h = 80 * k;
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  const lid = useSharedValue(state === 'open' ? 1 : 0);
  const coins = useSharedValue(0);
  useEffect(() => {
    const open = state === 'open' ? 1 : 0;
    if (calm) {
      turn.value = 0;
      lid.value = open;
      return;
    }
    if (state === 'ready') {
      const r = (to: number) => withTiming(to, { duration: 110, easing: Easing.inOut(Easing.sin) });
      turn.value = withRepeat(withSequence(r(-7), r(7), r(-6), r(6), r(0), withDelay(1400, r(0))), -1, false);
    } else turn.value = withTiming(0, { duration: 120 });
    if (open && lid.value === 0) coins.value = withSequence(withTiming(0, { duration: 1 }), withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }));
    lid.value = withTiming(open, { duration: 450, easing: Easing.out(Easing.back(1.6)) });
  }, [calm, coins, lid, state, turn]);
  const rock = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const top = useAnimatedStyle(() => ({ transform: [{ rotate: `${-26 * lid.value}deg` }] }));
  const lock = useAnimatedStyle(() => ({ opacity: 1 - lid.value }));
  return (
    <View style={{ width: size, height: 92 * k }}>
      <Animated.View style={[{ position: 'absolute', left: 4 * k, top: 8 * k, width: w, height: h, transformOrigin: `${48 * k}px ${h}px` }, rock]}>
        <Svg width={w} height={h} viewBox="0 0 96 80" style={{ position: 'absolute' }}>
          <Path d="M8 36h80v32a7 7 0 0 1-7 7H15a7 7 0 0 1-7-7z" fill="#a8602a" />
          <Path d="M8 44h80v6H8z" fill="#7f4720" />
          <Path d="M20 36v39M76 36v39" stroke="#FFC93C" strokeWidth={7} />
        </Svg>
        <Animated.View style={[{ position: 'absolute', width: w, height: h, transformOrigin: `${10 * k}px ${36 * k}px` }, top]}>
          <Svg width={w} height={h} viewBox="0 0 96 80">
            <Path d="M8 36V27C8 14 18 6 30 6h36c12 0 22 8 22 21v9z" fill="#c67a38" />
            <Path d="M20 36V9M76 36V9" stroke="#FFC93C" strokeWidth={7} />
            <Path d="M8 32h80v6H8z" fill="#FFC93C" />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', width: w, height: h }, lock]}>
          <Svg width={w} height={h} viewBox="0 0 96 80">
            <Rect x={39} y={29} width={18} height={21} rx={4} fill="#FFC93C" stroke="#7f4720" strokeWidth={2.5} />
            <Circle cx={48} cy={38} r={3} fill="#7f4720" />
          </Svg>
        </Animated.View>
      </Animated.View>
      {COINS.map(([x, y], i) => (
        <Coin key={i} at={coins} x={x} y={y} index={i} k={k} />
      ))}
    </View>
  );
}
