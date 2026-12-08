import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { LAB_PICTURES } from './pictures';

/* The design's Hooke's-law rig (board MeasurePlot): a steel spring hanging from the clamp of a retort stand beside a
   vertical metre rule, slotted masses on the hanger, and a magnifier on the pointer, read at eye level. Drawn on a
   358 × 520 grid and scaled to the width it is given. */

const W = 358;
const H = 520;
/** The rule's 0 cm mark, and pixels per cm. */
const ZERO = 158;
const PX = 5.5;
const CX = 220;
const R = 11;
const FONT = 'Nunito Sans';
const pc = (v: number, of: number) => `${(v / of) * 100}%` as const;

function helix(top: number, bottom: number) {
  const turns = 22;
  const steps = turns * 16;
  let front = '';
  let back = '';
  let px: number | null = null;
  let py = 0;
  for (let j = 0; j <= steps; j += 1) {
    const th = (j / 16) * Math.PI * 2;
    const x = CX + R * Math.sin(th);
    const y = top + (bottom - top) * (j / steps) + R * 0.28 * Math.cos(th);
    if (px !== null) {
      const seg = `M${px.toFixed(1)} ${py.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} `;
      if (Math.cos(th - Math.PI / 16) > 0) front += seg;
      else back += seg;
    }
    px = x;
    py = y;
  }
  return { front, back };
}

export function SpringRig({ reading, masses, accessibilityLabel }: { reading: number; masses: number; accessibilityLabel: string }) {
  const yP = ZERO + reading * PX;
  const { front, back } = helix(160, yP - 6);
  const stemY = yP + 16;
  const baseTop = stemY + 10 + masses * 9;

  // The magnifier: 100 px per cm around the reading, the pointer at its middle.
  const lx = 152;
  const ly = 288;
  const lr = 52;
  const ticks: { y: number; w: number; label?: string }[] = [];
  for (let k = Math.ceil((reading - 0.5) * 10 - 0.001); k <= Math.floor((reading + 0.5) * 10 + 0.001); k += 1) {
    const v = k / 10;
    const whole = k % 10 === 0;
    ticks.push({ y: ly + (v - reading) * 100, w: whole ? 22 : k % 5 === 0 ? 15 : 9, label: whole ? String(Math.round(v)) : undefined });
  }

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ width: '100%', aspectRatio: W / H, borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 0 0 #e2dfff' }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="wall" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#F6F7FA" />
            <Stop offset="1" stopColor="#E4E7EE" />
          </LinearGradient>
          <LinearGradient id="bench" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#5A606C" />
            <Stop offset="0.1" stopColor="#3A3E46" />
            <Stop offset="1" stopColor="#212328" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={457} fill="url(#wall)" />
        <Rect x={0} y={455} width={W} height={H - 455} fill="url(#bench)" />
        <Line x1={0} x2={W} y1={455} y2={455} stroke="#8A909C" strokeWidth={1} />
      </Svg>
      <Image source={LAB_PICTURES.retortStand} contentFit="fill" style={{ position: 'absolute', left: pc(-68, W), top: pc(-10, H), width: pc(313, W), height: pc(500, H) }} accessibilityIgnoresInvertColors />
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="rule" x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor="#F3DCAE" />
            <Stop offset="0.55" stopColor="#E8C88E" />
            <Stop offset="1" stopColor="#D4AC6A" />
          </LinearGradient>
          <LinearGradient id="steel" x1="208" x2="232" y1="0" y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#4B525C" />
            <Stop offset="0.45" stopColor="#EEF2F6" />
            <Stop offset="0.7" stopColor="#9AA2AD" />
            <Stop offset="1" stopColor="#3E444D" />
          </LinearGradient>
          <LinearGradient id="brass" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#F3D98A" />
            <Stop offset="0.45" stopColor="#C9993A" />
            <Stop offset="1" stopColor="#8F6A1E" />
          </LinearGradient>
          <ClipPath id="lens">
            <Circle cx={lx} cy={ly} r={lr} />
          </ClipPath>
        </Defs>
        {/* The metre rule, its 0 at the top, read in cm. */}
        <Rect x={262} y={148} width={34} height={282} rx={2} fill="url(#rule)" />
        {Array.from({ length: 49 * 2 + 1 }, (_, i) => i / 2).map((cm) => (
          <Line key={cm} x1={262} x2={262 + (cm % 5 === 0 ? 14 : cm % 1 === 0 ? 8 : 4)} y1={ZERO + cm * PX} y2={ZERO + cm * PX} stroke="#2A1D0C" strokeWidth={cm % 1 === 0 ? 1 : 0.6} opacity={cm % 1 === 0 ? 1 : 0.6} />
        ))}
        {Array.from({ length: 10 }, (_, i) => i * 5).map((cm) => (
          <SvgText key={`l${cm}`} x={279} y={ZERO + cm * PX + 3} fontSize={8} fontWeight="800" fill="#2A1D0C" fontFamily={FONT}>
            {String(cm)}
          </SvgText>
        ))}
        <Rect x={258} y={138} width={42} height={12} rx={2} fill="#8F949C" />

        {/* The spring, its pointer and hanger. */}
        <Path d="M220 136 L220 146 Q220 152 214 152 Q208 152 210 158" fill="none" stroke="#6B717B" strokeWidth={2.2} />
        <Path d={back} fill="none" stroke="#5C636D" strokeWidth={2} strokeLinecap="round" />
        <Path d={front} fill="none" stroke="url(#steel)" strokeWidth={2.8} strokeLinecap="round" />
        <Line x1={220} y1={yP} x2={262} y2={yP} stroke="#1D2230" strokeWidth={1.4} />
        <Path d={`M262 ${yP} l-7 -3 l0 6 z`} fill="#D92546" />
        <Path d={`M220 ${yP - 6} L220 ${yP + 6} Q220 ${yP + 12} 226 ${yP + 12} Q230 ${yP + 14} 220 ${yP + 16}`} fill="none" stroke="#6B717B" strokeWidth={2.2} />
        <Rect x={218.5} y={stemY} width={3} height={Math.max(0, baseTop - stemY)} fill="#8A9099" />
        {Array.from({ length: masses }, (_, i) => (
          <G key={i}>
            <Rect x={CX - 20} y={stemY + 10 + i * 9} width={40} height={8} rx={3} fill="url(#brass)" />
            <Rect x={CX - 2} y={stemY + 10 + i * 9} width={4} height={8} fill="#3C280A" opacity={0.55} />
          </G>
        ))}
        <Rect x={CX - 22} y={baseTop} width={44} height={5} rx={2} fill="#8D939C" />
        <Line x1={204} y1={288} x2={262} y2={yP} stroke="#14142B" strokeWidth={1.2} strokeDasharray="3 3" />

        {/* The magnifier on the pointer. */}
        <Circle cx={lx} cy={ly} r={lr + 5} fill="#3A3E46" />
        <G clipPath="url(#lens)">
          <Rect x={lx - lr} y={ly - lr} width={lr * 2} height={lr * 2} fill="#EEF0F4" />
          <Rect x={lx} y={ly - lr} width={lr} height={lr * 2} fill="#E9C98E" />
          {ticks.map((t) => (
            <G key={t.y}>
              <Line x1={lx} x2={lx + t.w} y1={t.y} y2={t.y} stroke="#2A1D0C" strokeWidth={1.2} />
              {t.label ? (
                <SvgText x={lx + 26} y={t.y + 5} fontSize={14} fontWeight="900" fill="#2A1D0C" fontFamily={FONT}>
                  {t.label}
                </SvgText>
              ) : null}
            </G>
          ))}
          <Line x1={lx - lr} x2={lx} y1={ly} y2={ly} stroke="#1D2230" strokeWidth={1.6} />
          <Path d={`M${lx - 8} ${ly - 4} L${lx + 1} ${ly} L${lx - 8} ${ly + 4} Z`} fill="#D92546" />
          <Circle cx={lx - 18} cy={ly - 22} r={30} fill="#FFFFFF" opacity={0.25} />
        </G>
        <SvgText x={lx} y={ly + lr + 22} fontSize={11} fontWeight="800" fill="#191930" fontFamily={FONT} textAnchor="middle" letterSpacing={0.4}>
          EYE LEVEL, NO PARALLAX
        </SvgText>
      </Svg>
    </View>
  );
}
