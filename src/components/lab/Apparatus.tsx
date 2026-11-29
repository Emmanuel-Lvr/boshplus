import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Image } from 'expo-image';

import { BURETTE_GEOMETRY, FLASK_GEOMETRY, flaskLiquidPath, LAB_PICTURES, TUBE_GEOMETRY, tubeLiquidPath } from './pictures';

/**
 * The Practical Lab's apparatus (design canvas "Practical Lab trainer"): the real equipment pictures from
 * docs/app-images-lab.md, with liquids, scales, the meniscus and colour changes drawn on top in react-native-svg so every
 * reading stays exact. The magnified burette close-up is drawn entirely in code.
 *
 * The drawings sit on a white panel in both themes, like a photo of a real bench.
 */

export const APPARATUS_BG = '#FFFFFF';
const INK = '#1B1B2F';
const SUB = '#3A3D55';
const MUTE = '#5C5F77';
const FONT = 'Nunito Sans';

/* ------------------------------------------------------------------ the titration bench */

const W = 356;
const H = 330;

/*
 * Where each picture stands in the 356 × 330 scene. The stand is drawn at a third of its size, so its clamp jaws are at
 * (180, 105); the burette is 200 high with its tube centred on the jaws; the flask's neck sits just under the burette tip.
 */
const STAND = { x: 10, y: 12, w: 563 / 3, h: 300 };
const BUR_S = 200 / BURETTE_GEOMETRY.h;
const BUR = { x: 180 - BURETTE_GEOMETRY.tubeCx * BUR_S, y: 5, w: BURETTE_GEOMETRY.w * BUR_S, h: 200 };
const FLASK_S = 110 / FLASK_GEOMETRY.h;
const FLASK = { x: 180 - (FLASK_GEOMETRY.w * FLASK_S) / 2, y: 200, w: FLASK_GEOMETRY.w * FLASK_S, h: 110 };
const TILE = { x: 105, y: 300, w: 150, h: 18 };
const SCALE_TOP = BUR.y + BURETTE_GEOMETRY.zero * BUR_S;
const SCALE_BOTTOM = BUR.y + BURETTE_GEOMETRY.fifty * BUR_S;
/** Scene units per cm³ on the bench burette. */
export const BENCH_PX = (SCALE_BOTTOM - SCALE_TOP) / 50;
const TUBE_L = BUR.x + BURETTE_GEOMETRY.innerLeft * BUR_S;
const TUBE_R = BUR.x + BURETTE_GEOMETRY.innerRight * BUR_S;
const LIQUID_BOTTOM = BUR.y + BURETTE_GEOMETRY.liquidBottom * BUR_S;
const TIP_Y = BUR.y + BUR.h;
/** The flask's liquid surface, in the flask picture's pixels. */
const FLASK_LIQUID_TOP = 640;
const DROP_FALL = FLASK.y + FLASK_LIQUID_TOP * FLASK_S - TIP_Y;

const pct = (v: number, of: number) => `${(v / of) * 100}%` as const;
const box = (b: { x: number; y: number; w: number; h: number }) => ({ position: 'absolute' as const, left: pct(b.x, W), top: pct(b.y, H), width: pct(b.w, W), height: pct(b.h, H) });

export interface BenchProps {
  /** The burette reading: where the acid's surface is, in cm³ from the top (0 to 50). */
  reading: number;
  /** The flask contents' colour. */
  flask: string;
  /** A colourless patch where the acid lands (near the end point). */
  streak?: boolean;
  /** Change it to make one drop fall. */
  dropKey?: number;
  /** Change it to swirl the flask. */
  swirlKey?: number;
  /** What the right-hand side shows: the reading (the end-point trainer), labels (the set-up), or nothing (a real exam: read it yourself). */
  side?: 'reading' | 'labels' | 'none';
  /** Before the burette is filled. */
  empty?: boolean;
  /** The burette solution's colour (acid by default) and how strongly it shows. */
  liquid?: string;
  liquidOpacity?: number;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A burette of acid clamped to a retort stand above a conical flask on a white tile: the real equipment pictures, with the
 * acid level, meniscus, scale, falling drop and the flask's colour drawn on top so the reading is always exact.
 */
export function Bench({ reading, flask, streak, dropKey = 0, swirlKey = 0, side = 'reading', empty, liquid = '#9FB6F5', liquidOpacity = 0.42, accessibilityLabel, style }: BenchProps) {
  const [scale, setScale] = useState(1);
  const onLayout = (e: LayoutChangeEvent) => setScale(e.nativeEvent.layout.width / W);
  const level = Math.max(0, Math.min(50, reading));
  const top = SCALE_TOP + level * BENCH_PX;

  const drop = useSharedValue(1);
  useEffect(() => {
    if (!dropKey) return;
    drop.value = 0;
    drop.value = withTiming(1, { duration: 450, easing: Easing.in(Easing.quad) });
  }, [dropKey, drop]);
  const dropStyle = useAnimatedStyle(() => ({
    opacity: dropKey ? interpolate(drop.value, [0, 0.15, 0.85, 1], [0, 1, 1, 0]) : 0,
    transform: [{ translateY: drop.value * DROP_FALL * scale }],
  }));

  const swirl = useSharedValue(0);
  useEffect(() => {
    if (!swirlKey) return;
    swirl.value = withSequence(withTiming(-7, { duration: 150 }), withTiming(7, { duration: 220 }), withTiming(-4, { duration: 200 }), withTiming(0, { duration: 180 }));
  }, [swirlKey, swirl]);
  const flaskStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${swirl.value}deg` }] }));

  const ticks = Array.from({ length: 11 }, (_, i) => ({ y: SCALE_TOP + i * 5 * BENCH_PX, long: i % 2 === 0 }));
  const labels = [0, 10, 20, 30, 40, 50];

  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: W / H, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="bbench" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#EDE7DD" />
            <Stop offset="1" stopColor="#D9CFBF" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={312} width={W} height={H - 312} fill="url(#bbench)" />
        <Ellipse cx={180} cy={318} rx={78} ry={4} fill="#000000" opacity={0.08} />
      </Svg>
      <Image source={LAB_PICTURES.retortStand} contentFit="fill" style={box(STAND)} accessibilityIgnoresInvertColors />
      <Image source={LAB_PICTURES.whiteTile} contentFit="fill" style={box(TILE)} accessibilityIgnoresInvertColors />
      <Image source={LAB_PICTURES.burette} contentFit="fill" style={box(BUR)} accessibilityIgnoresInvertColors />

      {/* The acid, its meniscus and the scale, drawn on the burette's glass. */}
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }} pointerEvents="none">
        {empty ? null : (
          <>
            <Rect x={TUBE_L} y={top} width={TUBE_R - TUBE_L} height={Math.max(0, LIQUID_BOTTOM - top)} fill={liquid} opacity={liquidOpacity} />
            <Path d={`M${TUBE_L} ${top} Q${(TUBE_L + TUBE_R) / 2} ${top + 4} ${TUBE_R} ${top}`} fill="none" stroke="#4F63B8" strokeWidth={1.2} />
          </>
        )}
        {ticks.map((t) => (
          <Line key={t.y} x1={TUBE_L} x2={TUBE_L + (t.long ? 6 : 3.5)} y1={t.y} y2={t.y} stroke={SUB} strokeWidth={0.9} />
        ))}
        {labels.map((n) => (
          <SvgText key={n} x={TUBE_R + 6} y={SCALE_TOP + 3 + n * BENCH_PX} fontSize={8} fontWeight="700" fill={SUB} fontFamily={FONT}>
            {String(n)}
          </SvgText>
        ))}
        {side === 'reading' ? (
          <>
            <SvgText x={236} y={40} fontSize={11} fontWeight="800" fill={MUTE} fontFamily={FONT}>
              Burette reading
            </SvgText>
            <SvgText x={236} y={64} fontSize={24} fontWeight="900" fill={INK} fontFamily={FONT}>
              {level.toFixed(2)}
            </SvgText>
            <SvgText x={236} y={80} fontSize={11} fontWeight="800" fill={MUTE} fontFamily={FONT}>
              cm³
            </SvgText>
          </>
        ) : null}
        {side === 'labels' ? (
          <>
            <SvgText x={232} y={40} fontSize={11} fontWeight="900" fill={INK} fontFamily={FONT}>
              Burette
            </SvgText>
            <SvgText x={232} y={56} fontSize={11} fill={MUTE} fontFamily={FONT}>
              0.100 mol/dm³ HCl
            </SvgText>
            <SvgText x={236} y={250} fontSize={11} fontWeight="900" fill={INK} fontFamily={FONT}>
              Conical flask
            </SvgText>
            <SvgText x={236} y={266} fontSize={11} fill={MUTE} fontFamily={FONT}>
              25.0 cm³ NaOH
            </SvgText>
            <SvgText x={236} y={280} fontSize={11} fill={MUTE} fontFamily={FONT}>
              + phenolphthalein
            </SvgText>
          </>
        ) : null}
      </Svg>

      {/* The flask, with its contents drawn on the glass, turning together when swirled. */}
      <Animated.View pointerEvents="none" style={[box(FLASK), { transformOrigin: '50% 95%' }, flaskStyle]}>
        <Image source={LAB_PICTURES.conicalFlask} contentFit="fill" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
        <Svg width="100%" height="100%" viewBox={`0 0 ${FLASK_GEOMETRY.w} ${FLASK_GEOMETRY.h}`}>
          {flask === 'transparent' ? null : <Path d={flaskLiquidPath(FLASK_LIQUID_TOP)} fill={flask} />}
          {streak ? <Ellipse cx={304} cy={FLASK_LIQUID_TOP + 22} rx={90} ry={18} fill="#FFFFFF" opacity={0.85} /> : null}
        </Svg>
      </Animated.View>

      {/* One drop falling from the jet into the flask. */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (180 - 2.5) * scale, top: (TIP_Y - 2) * scale, width: 5 * scale, height: 7 * scale, borderRadius: 4 * scale, backgroundColor: liquid }, dropStyle]} />
    </View>
  );
}

/* ------------------------------------------------------------------ the magnified burette */

const MW = 170;
const MH = 330;
/** 1.00 cm³ fills 300 px of the close-up. */
const MPX = 300;
const MTOP = 10;

/** A close-up of 1.00 cm³ of the burette scale with the meniscus at `value`. `start` is the first value shown. */
export function Magnifier({ value, start, eyeLine = true, liquid, accessibilityLabel, style }: { value: number; start: number; eyeLine?: boolean; /** A coloured solution (KMnO₄), drawn flat instead of the pale acid. */ liquid?: string; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const y = MTOP + (value - start) * MPX;
  const ticks = Array.from({ length: 11 }, (_, i) => ({ y: MTOP + i * 30, long: i % 5 === 0 }));
  const labels = [0, 0.5, 1].map((d) => ({ y: MTOP + d * MPX + 4, text: (start + d).toFixed(1) }));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: MW / MH, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${MW} ${MH}`}>
        <Defs>
          <LinearGradient id="mglass" x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor="#C9D3F5" />
            <Stop offset="0.2" stopColor="#FFFFFF" />
            <Stop offset="0.55" stopColor="#EEF2FF" />
            <Stop offset="1" stopColor="#B9C4EE" />
          </LinearGradient>
          <LinearGradient id="mliquid" x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor="#C3D2FF" />
            <Stop offset="0.3" stopColor="#E4EBFF" />
            <Stop offset="1" stopColor="#BCCBFA" />
          </LinearGradient>
        </Defs>
        <Rect x={45} y={-4} width={80} height={340} fill="url(#mglass)" stroke="#9AA6D6" strokeWidth={2} />
        <Path d={`M47 ${y - 12} Q85 ${y + 12} 123 ${y - 12} L123 334 L47 334 Z`} fill={liquid ?? 'url(#mliquid)'} opacity={liquid ? 0.85 : 1} />
        <Path d={`M47 ${y - 12} Q85 ${y + 12} 123 ${y - 12}`} fill="none" stroke="#5367B8" strokeWidth={2} />
        <Path d={`M47 ${y - 14} Q85 ${y + 6} 123 ${y - 14}`} fill="none" stroke="#FFFFFF" strokeWidth={1.5} opacity={0.8} />
        {ticks.map((t) => (
          <Line key={t.y} x1={47} x2={t.long ? 115 : 80} y1={t.y} y2={t.y} stroke={INK} strokeWidth={1.6} />
        ))}
        {labels.map((l) => (
          <SvgText key={l.text} x={6} y={l.y} fontSize={12} fontWeight="900" fill={INK} fontFamily={FONT}>
            {l.text}
          </SvgText>
        ))}
        <Rect x={100} y={0} width={7} height={MH} fill="#FFFFFF" opacity={0.6} />
        {eyeLine ? (
          <>
            <Line x1={2} x2={168} y1={y} y2={y} stroke="#FF8F1F" strokeWidth={2} strokeDasharray="6 5" />
            <SvgText x={128} y={y - 4} fontSize={10} fontWeight="900" fill="#8F4400" fontFamily={FONT}>
              eye
            </SvgText>
            <SvgText x={128} y={y + 7} fontSize={10} fontWeight="900" fill="#8F4400" fontFamily={FONT}>
              level
            </SvgText>
          </>
        ) : null}
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ a test tube */

/** A test tube of solution (the real picture, with the liquid drawn on the glass); a precipitate settles in when `ppt` is given. Change `pptKey` to replay it. */
export function TestTube({ liquid, ppt, pptKey = 0, accessibilityLabel, style }: { liquid: string; ppt: string | null; pptKey?: number; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const settle = useSharedValue(1);
  useEffect(() => {
    settle.value = 0;
    settle.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [pptKey, settle]);
  const pptStyle = useAnimatedStyle(() => ({ opacity: settle.value, transform: [{ translateY: (1 - settle.value) * -24 }] }));
  const white = ppt === '#FFFFFF';
  const { w, h } = TUBE_GEOMETRY;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: w / h }, style]}>
      <Image source={LAB_PICTURES.testTube} contentFit="fill" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute' }}>
        <Path d={tubeLiquidPath(380)} fill={liquid} opacity={0.88} />
        <Ellipse cx={102} cy={380} rx={72} ry={9} fill={liquid} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={3} />
      </Svg>
      {ppt ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, pptStyle]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
            <G>
              <Path d="M30 700 Q66 676 102 694 Q138 672 174 692 L174 838 L166 864 L146 882 L102 892 L60 882 L40 864 L30 838 Z" fill={ppt} stroke={white ? '#C9CCDA' : 'none'} strokeWidth={4} />
              <Circle cx={66} cy={740} r={10} fill={white ? '#E3E5EE' : '#FFFFFF'} opacity={0.35} />
              <Circle cx={136} cy={770} r={8} fill={white ? '#E3E5EE' : '#FFFFFF'} opacity={0.35} />
              <Circle cx={96} cy={820} r={10} fill={white ? '#E3E5EE' : '#FFFFFF'} opacity={0.3} />
              <Circle cx={88} cy={600} r={6} fill={ppt} stroke={white ? '#C9CCDA' : 'none'} />
              <Circle cx={140} cy={560} r={5} fill={ppt} stroke={white ? '#C9CCDA' : 'none'} />
            </G>
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
