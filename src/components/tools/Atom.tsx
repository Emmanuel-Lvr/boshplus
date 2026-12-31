import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { T } from '@/components/kit';

import { toolInk } from './ToolKit';

const SIZE = 236;
const C = SIZE / 2;

/** One shell's electrons: they pop into place, go round once, and rest. */
function Shell({ count, radius, dot, index, outer }: { count: number; radius: number; dot: number; index: number; outer: boolean }) {
  const calm = useReducedMotion();
  const pop = useSharedValue(calm ? 1 : 0);
  const turn = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    pop.value = withDelay(350 + index * 320, withTiming(1, { duration: 480, easing: Easing.out(Easing.back(1.5)) }));
    turn.value = withDelay(1500, withSequence(withTiming(index % 2 ? -360 : 360, { duration: 5200, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 0 })));
  }, [calm, index, pop, turn]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 3), transform: [{ rotate: `${turn.value}deg` }, { scale: 0.3 + 0.7 * pop.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE }, anim]}>
      <Svg width={SIZE} height={SIZE}>
        {Array.from({ length: count }, (_, k) => {
          const a = (k / count) * Math.PI * 2 - Math.PI / 2;
          return <Circle key={k} cx={C + radius * Math.cos(a)} cy={C + radius * Math.sin(a)} r={dot} fill={outer ? '#FFC93C' : '#38a3f5'} stroke="#ffffff" strokeWidth={dot > 5 ? 2 : 1.2} />;
        })}
      </Svg>
    </Animated.View>
  );
}

function Count({ n, index, outer, small }: { n: number; index: number; outer: boolean; small: boolean }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withDelay(450 + index * 320, withTiming(1, { duration: 360, easing: Easing.out(Easing.back(1.7)) }));
  }, [calm, index, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 3), transform: [{ scale: 0.4 + 0.6 * v.value }] }));
  return (
    <Animated.View style={[{ width: 50, height: small ? 28 : 42, borderRadius: small ? 9 : 14, alignItems: 'center', justifyContent: 'center', backgroundColor: outer ? '#FFC93C' : '#ffffff' }, anim]}>
      <T size={small ? 16 : 20} lh={small ? 21 : 26} w="900" color="#191930" maxFontSizeMultiplier={1}>
        {n}
      </T>
    </Animated.View>
  );
}

/** The inside of an atom: the symbol in the middle, a ring for each shell, the outer shell's electrons in gold. */
export function Atom({ symbol, colour, shells, label }: { symbol: string; colour: string; shells: readonly number[]; label: string }) {
  const c = toolInk();
  const inner = shells.length > 4 ? 40 : 46;
  const step = shells.length > 1 ? Math.min(30, (106 - inner) / (shells.length - 1)) : 0;
  const radius = (i: number) => (shells.length === 1 ? 62 : inner + i * step);
  // Neighbours on a full ring must not touch, nor the ones on the next ring.
  const dot = (n: number, i: number) => Math.min(8, step ? step * 0.36 : 8, ((Math.PI * radius(i)) / n) * 0.82);
  const nucleus = shells.length > 4 ? 22 : 27;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height: 250, borderRadius: 24, backgroundColor: c.stage, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
          {shells.map((_, i) => (
            <Circle key={i} cx={C} cy={C} r={radius(i)} fill="none" stroke={c.peg} strokeWidth={2.5} />
          ))}
        </Svg>
        {shells.map((n, i) => (
          <Shell key={i} count={n} radius={radius(i)} dot={dot(n, i)} index={i} outer={i === shells.length - 1} />
        ))}
        <View style={{ position: 'absolute', left: C - nucleus, top: C - nucleus, width: nucleus * 2, height: nucleus * 2, borderRadius: nucleus, alignItems: 'center', justifyContent: 'center', backgroundColor: colour }}>
          <T size={nucleus * 0.84} lh={nucleus * 1.15} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
            {symbol}
          </T>
        </View>
      </View>
      <View style={{ gap: shells.length > 4 ? 5 : 8 }}>
        {shells.map((n, i) => (
          <Count key={i} n={n} index={i} outer={i === shells.length - 1} small={shells.length > 4} />
        ))}
      </View>
    </View>
  );
}
