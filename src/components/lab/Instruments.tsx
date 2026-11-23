import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { APPARATUS_BG } from './Apparatus';

/**
 * Physics instruments for the Practical Lab, drawn in code so their readings are exact: a swinging pendulum, vernier
 * calipers, a micrometer screw gauge and a glass block with rays.
 */

const INK = '#1B1B2F';
const SUB = '#3A3D55';
const FONT = 'Nunito Sans';

/* ------------------------------------------------------------------ pendulum */

const PW = 240;
const PH = 260;
/** Pixels of thread per metre. */
const PX_PER_M = 240;

/** A pendulum on a stand that swings with the given period (seconds). `swinging` false holds it at rest, pulled aside. */
export function Pendulum({ length, periodS, swinging, accessibilityLabel, style }: { length: number; periodS: number; swinging: boolean; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const angle = useSharedValue(-12);
  useEffect(() => {
    cancelAnimation(angle);
    if (!swinging) {
      angle.value = withTiming(-12, { duration: 300 });
      return;
    }
    const half = (periodS * 1000) / 2;
    const ease = Easing.inOut(Easing.sin);
    angle.value = -12;
    angle.value = withRepeat(withSequence(withTiming(12, { duration: half, easing: ease }), withTiming(-12, { duration: half, easing: ease })), -1);
    return () => cancelAnimation(angle);
  }, [swinging, periodS, angle]);
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  const thread = Math.min(PH - 50, 20 + length * PX_PER_M);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: PW / PH, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${PW} ${PH}`} style={{ position: 'absolute' }}>
        <Rect x={0} y={PH - 16} width={PW} height={16} fill="#E4DBCC" />
        <Rect x={20} y={PH - 26} width={80} height={10} rx={3} fill="#5C607A" />
        <Rect x={40} y={10} width={7} height={PH - 30} rx={3} fill="#9AA0B8" />
        <Rect x={44} y={18} width={80} height={6} rx={3} fill="#9AA0B8" />
        <Rect x={112} y={12} width={16} height={18} rx={3} fill="#4B4F68" />
        <SvgText x={150} y={PH - 30} fontSize={12} fontWeight="900" fill={SUB} fontFamily={FONT}>
          {`l = ${length.toFixed(2)} m`}
        </SvgText>
      </Svg>
      {/* The thread and bob turn about the clamp. */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: `${((120 - 30) / PW) * 100}%`, top: `${(28 / PH) * 100}%`, width: `${(60 / PW) * 100}%`, height: `${((thread + 14) / PH) * 100}%`, transformOrigin: '50% 0%' }, swing]}>
        <Svg width="100%" height="100%" viewBox={`0 0 60 ${thread + 14}`}>
          <Line x1={30} y1={0} x2={30} y2={thread} stroke={SUB} strokeWidth={1.5} />
          <Circle cx={30} cy={thread} r={11} fill="#8A8FA8" stroke="#5C607A" strokeWidth={1.5} />
          <Circle cx={26} cy={thread - 4} r={3} fill="#FFFFFF" opacity={0.6} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------ vernier calipers */

const VW = 340;
const VH = 120;
/** Pixels per mm: wide enough on a phone to see which vernier mark lines up. */
const MM = 24;

/** A vernier scale showing `reading` mm: main scale above, the 10-division vernier below (each division 0.9 mm). */
export function VernierScale({ reading, accessibilityLabel, style }: { reading: number; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const start = Math.floor(reading) - 2;
  const x = (mm: number) => 10 + (mm - start) * MM;
  const main = Array.from({ length: 15 }, (_, k) => start + k);
  const vern = Array.from({ length: 11 }, (_, k) => k);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: VW / VH, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${VW} ${VH}`}>
        <Defs>
          <LinearGradient id="steel" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#E9EBF3" />
            <Stop offset="1" stopColor="#C9CDDC" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={4} width={VW} height={50} fill="url(#steel)" />
        {main.map((mm) => (
          <G key={mm}>
            <Line x1={x(mm)} x2={x(mm)} y1={54} y2={mm % 10 === 0 ? 30 : mm % 5 === 0 ? 38 : 44} stroke={INK} strokeWidth={1.2} />
            {mm % 10 === 0 ? (
              <SvgText x={x(mm) - 6} y={24} fontSize={12} fontWeight="900" fill={INK} fontFamily={FONT}>
                {String(mm / 10)}
              </SvgText>
            ) : null}
          </G>
        ))}
        <SvgText x={VW - 34} y={20} fontSize={10} fontWeight="800" fill={SUB} fontFamily={FONT}>
          cm
        </SvgText>
        <Rect x={x(reading) - 8} y={54} width={10 * 0.9 * MM + 16} height={52} rx={4} fill="#DDE1EE" stroke="#9AA0B8" />
        {vern.map((k) => {
          const vx = x(reading + k * 0.9);
          const long = k === 0 || k === 5 || k === 10;
          return (
            <G key={k}>
              <Line x1={vx} x2={vx} y1={54} y2={long ? 74 : 66} stroke={INK} strokeWidth={1.2} />
              {long ? (
                <SvgText x={vx - 3} y={88} fontSize={11} fontWeight="900" fill={INK} fontFamily={FONT}>
                  {String(k)}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ micrometer */

const MW = 340;
const MH = 170;
/** Pixels per mm along the sleeve. */
const SLEEVE = 120;

/** A micrometer showing `reading` mm: the sleeve scale (mm above the line, half mm below) and the thimble's 50 divisions. */
export function MicrometerScale({ reading, accessibilityLabel, style }: { reading: number; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const datum = 85;
  const sleeveEnd = 36 + reading * SLEEVE;
  const thimble = Math.round((reading * 100) % 50);
  const marks = Array.from({ length: Math.floor(reading * 2) + 1 }, (_, k) => k / 2);
  const divs = Array.from({ length: 15 }, (_, k) => thimble - 7 + k);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: MW / MH, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${MW} ${MH}`}>
        <Defs>
          <LinearGradient id="sleeve" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#EEF0F6" />
            <Stop offset="1" stopColor="#CDD1DF" />
          </LinearGradient>
          <LinearGradient id="thimble" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#D3D7E4" />
            <Stop offset="0.5" stopColor="#FFFFFF" />
            <Stop offset="1" stopColor="#B9BED0" />
          </LinearGradient>
        </Defs>
        <Rect x={10} y={55} width={sleeveEnd} height={60} fill="url(#sleeve)" />
        <Line x1={10} x2={sleeveEnd + 6} y1={datum} y2={datum} stroke={INK} strokeWidth={1.5} />
        {marks.map((m) => {
          const mx = 36 + m * SLEEVE;
          const whole = Number.isInteger(m);
          return (
            <G key={m}>
              <Line x1={mx} x2={mx} y1={datum} y2={whole ? datum - 16 : datum + 14} stroke={INK} strokeWidth={1.5} />
              {whole ? (
                <SvgText x={mx - 4} y={datum - 20} fontSize={12} fontWeight="900" fill={INK} fontFamily={FONT}>
                  {String(m)}
                </SvgText>
              ) : null}
            </G>
          );
        })}
        <Path d={`M${sleeveEnd} 20 L${MW - 10} 20 L${MW - 10} 150 L${sleeveEnd} 150 Z`} fill="url(#thimble)" stroke="#9AA0B8" />
        {divs.map((v) => {
          const y = datum - (v - thimble) * 8;
          const shown = ((v % 50) + 50) % 50;
          return (
            <G key={v}>
              <Line x1={sleeveEnd} x2={sleeveEnd + (shown % 5 === 0 ? 20 : 12)} y1={y} y2={y} stroke={INK} strokeWidth={1.2} />
              {shown % 5 === 0 ? (
                <SvgText x={sleeveEnd + 24} y={y + 4} fontSize={11} fontWeight="900" fill={INK} fontFamily={FONT}>
                  {String(shown)}
                </SvgText>
              ) : null}
            </G>
          );
        })}
        <SvgText x={14} y={140} fontSize={10} fontWeight="800" fill={SUB} fontFamily={FONT}>
          sleeve (mm)
        </SvgText>
        <SvgText x={MW - 92} y={164} fontSize={10} fontWeight="800" fill={SUB} fontFamily={FONT}>
          thimble × 0.01 mm
        </SvgText>
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ refraction */

const RW = 340;
const RH = 200;

/** A glass block with an incident and a refracted ray, the normal, and the two protractor readings. */
export function GlassBlock({ i, r, accessibilityLabel, style }: { i: number; r: number; accessibilityLabel: string; style?: StyleProp<ViewStyle> }) {
  const px = 170;
  const py = 70;
  const rad = (d: number) => (d * Math.PI) / 180;
  const inX = px - Math.sin(rad(i)) * 70;
  const inY = py - Math.cos(rad(i)) * 70;
  const outX = px + Math.tan(rad(r)) * 100;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[{ width: '100%', aspectRatio: RW / RH, backgroundColor: APPARATUS_BG }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${RW} ${RH}`}>
        <Rect x={60} y={py} width={220} height={100} fill="#DDEBFF" stroke="#7F95D6" strokeWidth={2} opacity={0.9} />
        <Line x1={px} x2={px} y1={10} y2={190} stroke="#5C5F77" strokeWidth={1.5} strokeDasharray="5 5" />
        <Line x1={inX} y1={inY} x2={px} y2={py} stroke="#E53935" strokeWidth={2.5} />
        <Line x1={px} y1={py} x2={outX} y2={py + 100} stroke="#E53935" strokeWidth={2.5} />
        <SvgText x={px - 64} y={py - 30} fontSize={13} fontWeight="900" fill={INK} fontFamily={FONT}>
          {`i = ${i}°`}
        </SvgText>
        <SvgText x={px + 10} y={py + 60} fontSize={13} fontWeight="900" fill={INK} fontFamily={FONT}>
          {`r = ${r}°`}
        </SvgText>
        <SvgText x={68} y={py + 94} fontSize={10} fontWeight="800" fill="#3D4F8F" fontFamily={FONT}>
          glass block
        </SvgText>
      </Svg>
    </View>
  );
}
