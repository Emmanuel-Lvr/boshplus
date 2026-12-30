import { memo } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { Run } from '@/components/invite/run';
import { EASE, kf } from '@/components/moments/kit';

const COLOURS = ['#FFC93C', '#7c4dff', '#22c55e', '#ff6b85', '#38bdf8'];

/** `n` paper bits that fly out of one point and fall, between `from` and `to` ms of a run. */
export const Burst = memo(function Burst({ run, n, x, y, reach, from, to, colour, fall = 130 }: { run: Run; n: number; x: number; y: number; reach: number; from: number; to: number; colour?: string; fall?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <Bit key={i} run={run} i={i} x={x} y={y} reach={reach} from={from} to={to} colour={colour} fall={fall} />
      ))}
    </>
  );
});

function Bit({ run, i, x, y, reach, from, to, colour, fall }: { run: Run; i: number; x: number; y: number; reach: number; from: number; to: number; colour?: string; fall: number }) {
  // Spread by the golden angle, so no two pieces go the same way.
  const a = (i * 137.5 * Math.PI) / 180;
  const far = reach * (0.62 + ((i * 53) % 38) / 100);
  const dx = Math.cos(a) * far;
  const dy = Math.sin(a) * far;
  const turn = ((i * 97) % 400) - 200;
  const span = to - from;
  const style = useAnimatedStyle(() => {
    const v = run.t.value - from;
    return {
      opacity: v <= 0 ? 0 : kf(v, span, [[0, 1], [60, 1], [100, 0]]),
      transform: [{ translateX: kf(v, span, [[0, 0], [55, dx]], EASE.soft) }, { translateY: kf(v, span, [[0, 0], [55, dy], [100, dy + fall]], EASE.inOut) }, { rotate: `${kf(v, span, [[0, 0], [100, turn * 2]])}deg` }, { scale: kf(v, span, [[0, 0.4], [30, 1]]) }],
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: i % 3 ? 9 : 11, height: i % 3 ? 15 : 11, borderRadius: i % 3 ? 3 : 6, backgroundColor: colour ?? COLOURS[i % COLOURS.length] }, style]} />;
}
