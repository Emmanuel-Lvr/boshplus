import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { useRun, type Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { useT } from '@/i18n';

import { Burst } from './Bits';

const APath = Animated.createAnimatedComponent(Path);

/** The seal breaks, the flap lifts, the letter comes up, and a red pen writes the score: 5 seconds, once. */
export const REVEAL_MS = 5000;
/** When the score is written and circled. */
export const WRITTEN = 3700;
const DROP_MS = 950;
/** Also called while a frame is drawn, off the main thread: without the word below the app would close. */
const pct = (ms: number) => {
  'worklet';
  return (ms / REVEAL_MS) * 100;
};

/** Handwritten figures on a 30 by 48 square, in the order the pen makes them. */
const FIGURES: Record<string, string[]> = {
  '0': ['M17 3C6 3 3 14 3 25s4 20 12 20 12-9 12-20S25 3 15 4'],
  '1': ['M7 13L17 3v42'],
  '2': ['M4 13C5 6 10 3 15 3c7 0 11 5 11 11 0 11-15 18-22 31h24'],
  '3': ['M5 7c8-7 20-4 20 5 0 7-7 10-12 10 7 0 14 3 14 11 0 13-17 15-24 6'],
  '4': ['M18 3L3 31h25', 'M20 18v28'],
  '5': ['M25 4H9L6 22c8-6 21-3 21 9 0 14-16 18-24 9'],
  '6': ['M23 4C11 9 3 20 3 32c0 9 5 13 12 13s12-5 12-12-5-11-11-11c-7 0-12 5-13 11'],
  '7': ['M3 4h24L11 45'],
  '8': ['M25 9C23 1 6 1 6 11c0 11 21 10 21 23 0 15-25 14-24-1C4 21 25 22 25 9'],
  '9': ['M26 15c0-15-23-15-22 1 1 13 21 12 22-1 0 13-3 24-11 30'],
};
/** Longer than any stroke above, so a finished line has no gap in it. */
const LINE = 150;

function Stroke({ d, run, from, to, width = 5, length = LINE }: { d: string; run: Run; from: number; to: number; width?: number; length?: number }) {
  const props = useAnimatedProps(() => {
    const k = kf(run.t.value, REVEAL_MS, [[pct(from), 0], [pct(to), 1]], EASE.inOut);
    return { strokeDashoffset: length * (1 - k), opacity: k > 0 ? 1 : 0 };
  });
  return <APath d={d} fill="none" stroke="#d42350" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${length} ${length}`} animatedProps={props} />;
}

function WrittenScore({ score, run }: { score: number; run: Run }) {
  const strokes = String(score).split('').flatMap((c, i) => FIGURES[c].map((d) => ({ d, x: i * 33 })));
  const wide = String(score).length * 33 - 3;
  const each = 1200 / strokes.length;
  const w = wide + 64;
  return (
    <Svg width={w} height={84} viewBox={`${-32} -18 ${w} 84`}>
      {strokes.map((s, i) => (
        <G key={i} x={s.x}>
          <Stroke d={s.d} run={run} from={1950 + i * each} to={1950 + (i + 0.86) * each} />
        </G>
      ))}
      <Stroke d={`M${wide * 0.7} -11C${-8} -20 -28 6 -25 26s24 34 ${wide / 2 + 28} 33S${wide + 28} 42 ${wide + 26} 20 ${wide * 0.8} -14 ${wide * 0.3} -9`} run={run} from={3250} to={WRITTEN} width={4} length={460} />
    </Svg>
  );
}

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const at = (deg: number) => `${(300 + 300 * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(300 + 300 * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
  return `M300 300L${at(i * 30)}L${at(i * 30 + 14)}z`;
}).join('');

const HALF_A = 'M42 4C24 0 8 14 6 34c-4 20 8 40 28 44l8-14-8-14 10-14-8-14z';
const HALF_B = 'M42 4c18-2 34 10 36 30 4 22-10 42-32 46H34l8-16-8-14 10-14-8-14z';
const SEAL_STAR = 'M42 22l6 12.5 13.5 1.8-9.9 9.4 2.5 13.5L42 52.6 29.9 59.2l2.5-13.5-9.9-9.4L36 34.5z';

/** The envelope on a 300 by 400 stage. `onBreak` when the student taps the seal. */
export function RevealScene({ run, broken, onBreak, subject, who, score, max, scale }: { run: Run; broken: boolean; onBreak: () => void; subject: string; who: string; score: number; max: number; scale: number }) {
  const t = useT();
  const drop = useRun(DROP_MS, { auto: true });
  const beat = useRun(1500, { rest: 'end' });
  const { play } = beat;
  // Twice the seal swells, so it is clear that it can be tapped.
  useEffect(() => {
    if (broken) return;
    const a = setTimeout(play, DROP_MS + 500);
    const b = setTimeout(play, DROP_MS + 3200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [broken, play]);

  const env = useAnimatedStyle(() => {
    const d = drop.t.value;
    const v = run.t.value;
    return {
      transform: [
        { translateY: kf(d, DROP_MS, [[0, -420], [45, 0], [62, -16], [78, 0]], EASE.inOut) },
        { translateX: kf(v, REVEAL_MS, [[0, 0], [2, -5], [4, 5], [6, -3], [8, 0]]) },
        { rotate: `${kf(d, DROP_MS, [[0, -16], [45, 3], [62, 0]], EASE.inOut)}deg` },
      ],
    };
  });
  const seal = useAnimatedStyle(() => ({ transform: [{ scale: kf(beat.t.value, 1500, [[0, 1], [35, 1.13], [65, 0.96], [100, 1]], EASE.inOut) }] }));
  const halfA = useAnimatedStyle(() => ({ opacity: kf(run.t.value, REVEAL_MS, [[5, 1], [12, 0]]), transform: [{ translateX: kf(run.t.value, REVEAL_MS, [[0, 0], [12, -62]], EASE.out) }, { translateY: kf(run.t.value, REVEAL_MS, [[0, 0], [12, 70]], EASE.in) }, { rotate: `${kf(run.t.value, REVEAL_MS, [[0, 0], [12, -70]])}deg` }] }));
  const halfB = useAnimatedStyle(() => ({ opacity: kf(run.t.value, REVEAL_MS, [[5, 1], [12, 0]]), transform: [{ translateX: kf(run.t.value, REVEAL_MS, [[0, 0], [12, 62]], EASE.out) }, { translateY: kf(run.t.value, REVEAL_MS, [[0, 0], [12, 78]], EASE.in) }, { rotate: `${kf(run.t.value, REVEAL_MS, [[0, 0], [12, 80]])}deg` }] }));
  const star = useAnimatedStyle(() => ({ opacity: kf(run.t.value, REVEAL_MS, [[5, 1], [13, 0]]), transform: [{ translateY: kf(run.t.value, REVEAL_MS, [[0, 0], [13, -44]], EASE.out) }, { scale: kf(run.t.value, REVEAL_MS, [[0, 1], [13, 1.7]], EASE.out) }, { rotate: `${kf(run.t.value, REVEAL_MS, [[0, 0], [13, 144]])}deg` }] }));
  const shut = useAnimatedStyle(() => {
    const s = kf(run.t.value, REVEAL_MS, [[13, 1], [23, -0.92]], EASE.cubic);
    return { opacity: s > 0 ? 1 : 0, transform: [{ scaleY: Math.max(0.01, s) }] };
  });
  const lifted = useAnimatedStyle(() => {
    const s = kf(run.t.value, REVEAL_MS, [[13, 1], [23, -0.92]], EASE.cubic);
    return { opacity: s < 0 ? 1 : 0, transform: [{ scaleY: Math.min(-0.01, s) }] };
  });
  const letter = useAnimatedStyle(() => ({ transform: [{ translateY: kf(run.t.value, REVEAL_MS, [[21, 0], [38, -188]], EASE.back) }] }));
  const rays = useAnimatedStyle(() => ({ opacity: kf(run.t.value, REVEAL_MS, [[70, 0], [78, 1]]), transform: [{ scale: kf(run.t.value, REVEAL_MS, [[70, 0.5], [88, 1]], EASE.soft) }] }));
  const flap = (
    <Svg width={300} height={112} viewBox="0 0 300 112">
      <Path d="M16 0h268q16 0 16 16v10L162 108q-12 8-24 0L0 26V16Q0 0 16 0z" fill="#efe9ff" />
    </Svg>
  );
  return (
    <View style={{ width: 300 * scale, height: 404 * scale }}>
      <View style={{ width: 300, height: 404, transformOrigin: 'left top', transform: [{ scale }] }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -150, top: -160 }, rays]}>
          <Svg width={600} height={600}>
            <Path d={RAYS} fill="#ffffff" opacity={0.11} />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 200, width: 300, height: 200, transformOrigin: '50% 100%' }, env]}>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, transformOrigin: '50% 0%' }, lifted]}>{flap}</Animated.View>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, backgroundColor: '#d9ceff' }} />
          <Animated.View accessibilityElementsHidden={!broken} importantForAccessibility={broken ? 'auto' : 'no-hide-descendants'} style={[{ position: 'absolute', left: 18, top: 10, width: 264, height: 184, borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', paddingTop: 10 }, letter]}>
            <T size={17} lh={22} w="900" color="#191930" center numberOfLines={1} maxFontSizeMultiplier={1} style={{ paddingHorizontal: 10 }}>
              {subject}
            </T>
            <T size={14} lh={18} w="700" color="#4b4b66" center numberOfLines={1} maxFontSizeMultiplier={1} style={{ minHeight: 18 }}>
              {who}
            </T>
            <View accessible accessibilityRole="image" accessibilityLabel={t('mock.scoreOnly', { score, max })} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
              <WrittenScore score={score} run={run} />
              <T size={28} lh={36} w="900" color="#191930" maxFontSizeMultiplier={1}>
                /{max}
              </T>
            </View>
          </Animated.View>
          <Svg pointerEvents="none" width={300} height={200} viewBox="0 0 300 200" style={{ position: 'absolute' }}>
            <Path d="M0 22L128 112q22 14 44 0L300 22V184a16 16 0 0 1-16 16H16a16 16 0 0 1-16-16z" fill="#ffffff" />
            <Path d="M4 194L122 108M296 194L178 108" stroke="#d9ceff" strokeWidth={4} strokeLinecap="round" />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, transformOrigin: '50% 0%' }, shut]}>
            {flap}
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 108, top: 58, width: 84, height: 84 }, seal]} pointerEvents={broken ? 'none' : 'auto'}>
            <Pressable accessible={!broken} accessibilityRole="button" accessibilityLabel={t('mock.breakSeal')} onPress={onBreak} disabled={broken} style={{ width: 84, height: 84 }}>
              <Animated.View style={[{ position: 'absolute' }, halfA]}>
                <Svg width={84} height={84}>
                  <Path d={HALF_A} fill="#c2183f" />
                </Svg>
              </Animated.View>
              <Animated.View style={[{ position: 'absolute' }, halfB]}>
                <Svg width={84} height={84}>
                  <Path d={HALF_B} fill="#d42350" />
                </Svg>
              </Animated.View>
              <Animated.View style={[{ position: 'absolute' }, star]}>
                <Svg width={84} height={84}>
                  <Path d={SEAL_STAR} fill="#FFC93C" />
                </Svg>
              </Animated.View>
            </Pressable>
          </Animated.View>
        </Animated.View>
        {broken ? (
          <>
            <Burst run={run} n={10} x={145} y={296} reach={95} from={120} to={900} colour="#c2183f" fall={60} />
            <Burst run={run} n={28} x={145} y={110} reach={215} from={WRITTEN} to={REVEAL_MS} />
          </>
        ) : null}
      </View>
    </View>
  );
}
