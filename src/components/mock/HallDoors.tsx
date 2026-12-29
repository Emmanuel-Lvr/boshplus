import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useRun, type Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { Float } from '@/components/ui/motion';
import { StudentAvatar } from '@/components/profile/StudentAvatar';

import { LockBody, LockBow } from './MockArt';

/** The lock springs, the doors swing back, the desks come up and the student walks in. */
export const DOORS_MS = 3600;

const W = 190;
const H = 236;
/** The arch round the doors, and its length. */
const ARCH = 'M8 246V105a97 97 0 0 1 194 0v141';
const ARCH_LEN = 2 * 141 + Math.PI * 97;

/** The exam hall. `part` fills the arch as the hour comes; `run` opens it. */
export function HallDoors({ width, title, clock, part, run, avatar, open }: { width: number; title: string; clock: string; part: number; run: Run; avatar: string | null; open: boolean }) {
  const left = (width - W) / 2;
  const bow = useAnimatedStyle(() => ({ transform: [{ translateY: kf(run.t.value, DOORS_MS, [[0, 0], [8, -8]], EASE.back) }, { rotate: `${kf(run.t.value, DOORS_MS, [[0, 0], [8, 26]], EASE.back)}deg` }] }));
  const fall = useAnimatedStyle(() => ({ opacity: kf(run.t.value, DOORS_MS, [[14, 1], [22, 0]]), transform: [{ translateY: kf(run.t.value, DOORS_MS, [[10, 0], [22, 130]], EASE.in) }, { rotate: `${kf(run.t.value, DOORS_MS, [[10, 0], [22, 40]], EASE.in)}deg` }] }));
  const walk = useAnimatedStyle(() => {
    const v = run.t.value;
    return {
      transform: [
        { translateX: kf(v, DOORS_MS, [[54, 0], [78, -9], [92, -21]], EASE.inOut) },
        { translateY: kf(v, DOORS_MS, [[50, 0], [58, -22], [62, -16], [72, -58], [77, -50], [86, -82], [92, -68]], EASE.inOut) },
        { scale: kf(v, DOORS_MS, [[50, 1], [58, 0.9], [72, 0.74], [86, 0.6]], EASE.inOut) },
      ],
    };
  });
  return (
    <View style={{ height: 372, borderRadius: 26, backgroundColor: '#2f1a99', marginBottom: 5, boxShadow: '0 5px 0 0 #1f0f70', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 46, backgroundColor: '#1f0f70' }} />
      <View accessible accessibilityRole="timer" accessibilityLabel={`${title} ${clock}`} style={{ paddingTop: 14 }}>
        <T size={15} lh={20} w="800" color="#ffffff" center>
          {title}
        </T>
        <T size={44} lh={52} w="900" color="#ffffff" center maxFontSizeMultiplier={1.1} style={{ fontVariant: ['tabular-nums'] }}>
          {clock}
        </T>
      </View>
      <View style={{ position: 'absolute', left, bottom: 26, width: W, height: H, borderTopLeftRadius: W / 2, borderTopRightRadius: W / 2, backgroundColor: '#ffe9a8', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 35, top: 18, width: 120, height: 120, borderRadius: 60, backgroundColor: '#fff6d6' }} />
        {Array.from({ length: 12 }, (_, i) => (
          <HallDesk key={i} i={i} run={run} />
        ))}
        <Leaf side="left" run={run} />
        <Leaf side="right" run={run} />
      </View>
      <Svg width={210} height={256} viewBox="0 0 210 256" style={{ position: 'absolute', left: left - 10, bottom: 24 }}>
        <Path d={ARCH} fill="none" stroke="#5a3fd0" strokeWidth={9} strokeLinecap="round" />
        {part > 0 ? <Path d={ARCH} fill="none" stroke="#FFC93C" strokeWidth={9} strokeLinecap="round" strokeDasharray={`${ARCH_LEN} ${ARCH_LEN}`} strokeDashoffset={ARCH_LEN * (1 - Math.min(1, part))} /> : null}
      </Svg>
      <Animated.View style={[{ position: 'absolute', left: width / 2 - 29, bottom: 100 }, fall]}>
        <Animated.View style={[{ position: 'absolute', transformOrigin: 'right bottom' }, bow]}>
          <LockBow size={58} />
        </Animated.View>
        <LockBody size={58} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: width / 2 - 25, bottom: 14 }, walk]}>
        {open ? <Face avatar={avatar} /> : <Float amplitude={5} tilt={0}><Face avatar={avatar} /></Float>}
      </Animated.View>
    </View>
  );
}

const Face = ({ avatar }: { avatar: string | null }) => (
  <View style={{ borderRadius: 26, borderWidth: 4, borderColor: '#FFC93C' }}>
    <StudentAvatar id={avatar} size={42} />
  </View>
);

function HallDesk({ i, run }: { i: number; run: Run }) {
  const at = 20 + i * 1.3;
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, DOORS_MS, [[at, 0], [at + 8, 1]]), transform: [{ translateY: kf(run.t.value, DOORS_MS, [[at, 12], [at + 11, 0]], EASE.back) }] }));
  return <Animated.View style={[{ position: 'absolute', left: 22 + (i % 4) * 39, top: 118 + Math.floor(i / 4) * 36, width: 28, height: 16, borderRadius: 5, backgroundColor: i === 5 ? '#7c4dff' : '#d9b266' }, style]} />;
}

/** One leaf of the double door. It turns on its own hinge. */
function Leaf({ side, run }: { side: 'left' | 'right'; run: Run }) {
  const l = side === 'left';
  const style = useAnimatedStyle(() => {
    const turn = kf(run.t.value, DOORS_MS, [[18, 0], [54, l ? -100 : 100]], EASE.cubic);
    // Past the edge a leaf shows nothing; without this its back would.
    return { opacity: Math.abs(turn) > 89 ? 0 : 1, transform: turn === 0 ? [] : [{ perspective: 700 }, { rotateY: `${turn}deg` }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: W / 2, backgroundColor: '#a5682a', borderWidth: 5, borderColor: '#7d4a17', transformOrigin: l ? 'left' : 'right' }, l ? { left: 0, borderTopLeftRadius: 92 } : { right: 0, borderTopRightRadius: 92 }, style]}>
      <View style={{ position: 'absolute', left: 13, right: 13, top: 60, height: 58, borderRadius: 7, backgroundColor: '#8f5820' }} />
      <View style={{ position: 'absolute', left: 13, right: 13, top: 132, height: 78, borderRadius: 7, backgroundColor: '#8f5820' }} />
      <View style={[{ position: 'absolute', top: 120, width: 11, height: 11, borderRadius: 6, backgroundColor: '#FFC93C' }, l ? { right: 6 } : { left: 6 }]} />
    </Animated.View>
  );
}

/** 3, 2, 1: each number falls in and shrinks away. */
export function LastSeconds({ n }: { n: number }) {
  const run = useRun(950, { auto: true });
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, 950, [[0, 0], [25, 1], [75, 1], [100, 0]]), transform: [{ scale: kf(run.t.value, 950, [[0, 2.2], [25, 1], [75, 1], [100, 0.6]], EASE.out) }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 5, borderRadius: 26, backgroundColor: 'rgba(31,15,112,0.72)', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={style}>
        <T size={180} lh={200} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
          {n}
        </T>
      </Animated.View>
    </View>
  );
}
