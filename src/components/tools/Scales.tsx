import { useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';

import { kp, T } from '@/components/kit';
import { getElementBySymbol } from '@/studytools/chemistry/elements';
import type { Species } from '@/studytools/chemistry/balance';
import { prettyFormula } from '@/studytools/chemistry/pretty';

import { FAMILY_COLOUR } from './ElementTiles';

const DW = 358;
const HEIGHT = 250;
/** Half the beam, and its height. */
const ARM = 100;
const PIVOT = 44;

/** The colours chemistry models use; the rest take their family's. */
const BALL: Record<string, { fill: string; ink: string }> = {
  H: { fill: '#eef1ff', ink: '#191930' },
  C: { fill: '#3a3a4d', ink: '#ffffff' },
  N: { fill: '#2f5fd0', ink: '#ffffff' },
  O: { fill: '#d92d3a', ink: '#ffffff' },
  S: { fill: '#f0c419', ink: '#191930' },
  Cl: { fill: '#1f9d4d', ink: '#ffffff' },
};
const ball = (symbol: string) => BALL[symbol] ?? { fill: FAMILY_COLOUR[getElementBySymbol(symbol)?.category ?? 'transition-metal'], ink: '#ffffff' };

export interface Pile extends Species {
  /** How many of it stand on the pan. */
  n: number;
}
export const massOf = (atoms: Species['atoms']) => Object.entries(atoms).reduce((sum, [symbol, n]) => sum + (getElementBySymbol(symbol)?.mass ?? 0) * n, 0);
const weigh = (piles: readonly Pile[]) => piles.reduce((sum, x) => sum + massOf(x.atoms) * x.n, 0);

const M = 44;
/** One molecule as balls: the odd one in the middle, the others round it. A big one is a tag with its formula. */
function Molecule({ species }: { species: Species }) {
  const atoms = Object.entries(species.atoms).flatMap(([symbol, n]) => Array.from({ length: Math.min(n, 12) }, () => symbol));
  if (atoms.length > 8) {
    const text = prettyFormula(species.formula);
    return (
      <View style={{ width: M, height: M, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: M + 4, paddingVertical: 5, borderRadius: 9, backgroundColor: '#7c4dff', borderWidth: 2, borderColor: '#191930' }}>
          <T size={12} lh={15} w="900" center color="#ffffff" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1}>
            {text}
          </T>
        </View>
      </View>
    );
  }
  const r = (symbol: string) => (symbol === 'H' ? 7.5 : 11);
  // The fewest-of-its-kind atom that is not hydrogen stands in the middle (N in NH₃, C in CO₂, O in H₂O).
  const middle = atoms.length > 2 ? [...new Set(atoms)].sort((a, b) => Number(a === 'H') - Number(b === 'H') || species.atoms[a] - species.atoms[b])[0] : undefined;
  const round = [...atoms];
  if (middle) round.splice(round.indexOf(middle), 1);
  const placed = round.map((symbol, i) => {
    if (atoms.length === 1) return { symbol, x: 0, y: 0 };
    const a = atoms.length === 2 ? i * Math.PI : (i / round.length) * Math.PI * 2 - Math.PI / 2 + (round.length === 2 ? Math.PI / 2 : 0);
    const d = middle ? 13 : r(symbol) * 0.85;
    return { symbol, x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  const all = middle ? [...placed, { symbol: middle, x: 0, y: 0 }] : placed;
  return (
    <Svg width={M} height={M} viewBox={`${-M / 2} ${-M / 2} ${M} ${M}`}>
      {all.map((a, i) => (
        <Circle key={i} cx={a.x} cy={a.y} r={r(a.symbol)} fill={ball(a.symbol).fill} stroke="#191930" strokeWidth={1.8} />
      ))}
      {all.map((a, i) =>
        atoms.length <= 5 ? (
          <SvgText key={i} x={a.x} y={a.y + 3.5} textAnchor="middle" fontSize={a.symbol === 'H' ? 8.5 : 10} fontWeight="900" fill={ball(a.symbol).ink}>
            {a.symbol}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}

/** Falls onto the pan from above. */
function Falling({ index, children }: { index: number; children: React.ReactNode }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withDelay(index * 70, withTiming(1, { duration: 480, easing: Easing.out(Easing.bounce) }));
  }, [calm, index, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 5), transform: [{ translateY: (v.value - 1) * 90 }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

/** At most six molecules are drawn on a pan; the rest are written as a number. */
function Pan({ piles }: { piles: readonly Pile[] }) {
  const total = piles.reduce((sum, x) => sum + x.n, 0);
  const each = total <= 6 ? 6 : Math.max(1, Math.floor(6 / piles.length));
  const items = piles.flatMap((x, k) => Array.from({ length: Math.min(x.n, each) }, (_, i) => ({ key: `${k}:${i}`, species: x, more: i === each - 1 && x.n > each ? x.n : 0 })));
  const wide = items.length > 4 ? 3 : 2;
  const small = items.length > 4 ? 0.82 : 1;
  return (
    <View style={{ width: 128, height: 150 }}>
      <View style={{ position: 'absolute', left: 64 - (wide * M * small) / 2, bottom: 76, width: wide * M * small + 1, flexDirection: 'row', flexWrap: 'wrap-reverse', justifyContent: 'center' }}>
        {items.map((x, i) => (
          <View key={x.key} style={{ width: M * small, height: M * small - 4, alignItems: 'center', justifyContent: 'center' }}>
            <Falling index={i}>
              <View style={{ transform: [{ scale: small }] }}>
                <Molecule species={x.species} />
              </View>
              {x.more ? (
                <View style={{ position: 'absolute', right: -5, top: -6, paddingHorizontal: 5, borderRadius: 9, backgroundColor: '#FFC93C', borderWidth: 1.5, borderColor: '#191930' }}>
                  <T size={12} lh={16} w="900" color="#191930" maxFontSizeMultiplier={1}>
                    ×{x.more}
                  </T>
                </View>
              ) : null}
            </Falling>
          </View>
        ))}
      </View>
      <Svg width={128} height={102} viewBox="-64 0 128 102" style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <Path d="M-62 28h124a62 24 0 0 1-124 0z" fill="#FFC93C" />
        <Path d="M-62 28h124" stroke="#d9a313" strokeWidth={5} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** A balance scale holding both sides of a reaction. It tips by the real masses. */
export function Scales({ left, right, balanced, label }: { left: readonly Pile[]; right: readonly Pile[]; balanced: boolean; label: string }) {
  const p = kp();
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const scale = Math.min(1.15, (Math.min(width, 640) - 32) / DW);
  const a = weigh(left);
  const b = weigh(right);
  // Down to the heavier side, never so far that the pans touch the foot.
  const goal = balanced ? 0 : Math.max(-13, Math.min(13, (-(a - b) / Math.max(a, b, 1)) * 34));
  const angle = useSharedValue(goal);
  const last = useRef(goal);
  useEffect(() => {
    const by = goal - last.current;
    last.current = goal;
    if (calm || by === 0) {
      angle.value = goal;
      return;
    }
    // Swings past, back, and settles.
    const go = (to: number, duration: number) => withTiming(to, { duration, easing: Easing.inOut(Easing.quad) });
    angle.value = withDelay(260, withSequence(go(goal + by * 0.32, 340), go(goal - by * 0.16, 300), go(goal + by * 0.07, 260), go(goal, 220)));
  }, [angle, calm, goal]);
  const beam = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  const down = useAnimatedStyle(() => ({ transform: [{ translateY: -ARM * Math.sin((angle.value * Math.PI) / 180) }] }));
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: ARM * Math.sin((angle.value * Math.PI) / 180) }] }));
  const pan = (x: number, piles: readonly Pile[], style: typeof down) => (
    <Animated.View style={[{ position: 'absolute', left: x - 64, top: PIVOT, width: 128, height: 150 }, style]}>
      <Svg width={128} height={80} viewBox="-64 0 128 80" style={{ position: 'absolute' }}>
        <Path d="M0 0L-52 76M0 0L52 76" stroke={p.sub} strokeWidth={3} />
      </Svg>
      <Pan piles={piles} />
    </Animated.View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height: HEIGHT * scale }}>
      <View style={{ position: 'absolute', left: '50%', bottom: 0, width: DW, height: HEIGHT, marginLeft: -DW / 2, transform: [{ scale }], transformOrigin: 'bottom' }}>
        <Svg width={DW} height={HEIGHT} style={{ position: 'absolute' }}>
          <Path d={`M179 ${PIVOT}V${HEIGHT - 26}`} stroke="#7c4dff" strokeWidth={12} />
          <Path d={`M118 ${HEIGHT}a61 30 0 0 1 122 0z`} fill="#7c4dff" />
        </Svg>
        {pan(79, left, down)}
        {pan(279, right, up)}
        <Animated.View style={[{ position: 'absolute', left: 179 - 110, top: PIVOT - 15, width: 220, height: 30 }, beam]}>
          <Svg width={220} height={30}>
            <Path d="M10 15H210" stroke="#5a2fd6" strokeWidth={10} strokeLinecap="round" />
            <Circle cx={10} cy={15} r={7} fill="#FFC93C" />
            <Circle cx={210} cy={15} r={7} fill="#FFC93C" />
            <Circle cx={110} cy={15} r={13} fill={balanced ? '#11a24a' : '#7c4dff'} stroke="#ffffff" strokeWidth={4} />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}
