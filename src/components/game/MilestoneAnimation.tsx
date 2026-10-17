import { Image } from 'expo-image';
import { useEffect, useId, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';

import { Float, PopIn, Rise, useCountUp } from '@/components/ui/motion';
import type { MilestonePose, MilestoneTheme, MilestoneTier } from '@/data/streak-milestones';
import { fontFamilyForWeight } from '@/theme';

const BLACK = fontFamilyForWeight('900');
const HERO_WIDTH = 340;

/* ------------------------------------------------------------------ glossy sticker lettering */

/**
 * Big sticker-style lettering, as in the milestone designs: a top-to-bottom colour fill, a light rim, a thick dark outline
 * and a drop shadow under it, with a shine across the top half. Drawn with SVG because React Native text cannot take a
 * gradient fill or an outline. `width` is the drawing's width; the text is centred in it.
 */
function GlossyText({ text, size, width, theme }: { text: string; size: number; width: number; theme: MilestoneTheme }) {
  const id = useId().replace(/:/g, '');
  const stroke = Math.max(6, size * 0.11);
  const drop = Math.max(4, size * 0.06);
  const height = size * 1.02 + stroke + drop;
  const x = width / 2;
  const y = size * 0.8 + stroke / 2;
  const common = { x, y, fontSize: size, fontFamily: BLACK, textAnchor: 'middle' as const, letterSpacing: size * -0.02 };
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`fill${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.1" stopColor={theme.numberTop} />
          <Stop offset="0.85" stopColor={theme.numberBottom} />
        </LinearGradient>
        <LinearGradient id={`shine${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.05" stopColor="#FFFFFF" stopOpacity={0.75} />
          <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <SvgText {...common} y={y + drop} fill={theme.shadow} stroke={theme.shadow} strokeWidth={stroke} strokeLinejoin="round">
        {text}
      </SvgText>
      <SvgText {...common} fill={theme.outline} stroke={theme.outline} strokeWidth={stroke} strokeLinejoin="round">
        {text}
      </SvgText>
      <SvgText {...common} fill="none" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={stroke * 0.32} strokeLinejoin="round">
        {text}
      </SvgText>
      <SvgText {...common} fill={`url(#fill${id})`}>
        {text}
      </SvgText>
      <SvgText {...common} fill={`url(#shine${id})`}>
        {text}
      </SvgText>
    </Svg>
  );
}

/* ------------------------------------------------------------------ the ribbon */

/** The "STREAK!" banner across the bottom of the number: a curved band with folded ends. */
function Ribbon({ theme }: { theme: MilestoneTheme }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg width={280} height={68} viewBox="0 0 280 68">
      <Defs>
        <LinearGradient id={`band${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={theme.ribbonTop} />
          <Stop offset="1" stopColor={theme.ribbonBottom} />
        </LinearGradient>
      </Defs>
      {/* Folded ends sit behind the band, a little lower. */}
      <Path d="M0,22 L58,22 L58,64 L0,64 L16,43 Z" fill={theme.ribbonFold} />
      <Path d="M280,22 L222,22 L222,64 L280,64 L264,43 Z" fill={theme.ribbonFold} />
      <Path d="M40,54 L58,64 L58,52 Z" fill={theme.shadow} opacity={0.55} />
      <Path d="M240,54 L222,64 L222,52 Z" fill={theme.shadow} opacity={0.55} />
      <Path d="M38,8 Q140,-2 242,8 L242,54 Q140,44 38,54 Z" fill={`url(#band${id})`} stroke={theme.ribbonFold} strokeWidth={2} />
      <Path d="M44,12 Q140,3 236,12" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={3} fill="none" strokeLinecap="round" />
      <SvgText x={140} y={39} fontSize={25} fontFamily={BLACK} textAnchor="middle" letterSpacing={1} stroke={theme.ribbonFold} strokeWidth={5} strokeLinejoin="round" fill={theme.ribbonFold}>
        STREAK!
      </SvgText>
      <SvgText x={140} y={39} fontSize={25} fontFamily={BLACK} textAnchor="middle" letterSpacing={1} fill="#FFFFFF">
        STREAK!
      </SvgText>
    </Svg>
  );
}

/* ------------------------------------------------------------------ stars, rays, fireworks */

function starPoints(size: number): string {
  const c = size / 2;
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? size * 0.21 : size * 0.48;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${c + Math.cos(a) * r},${c + Math.sin(a) * r}`;
  }).join(' ');
}

/** A gold star that pops in after `delay`, then twinkles. */
function Star({ size, left, top, delay }: { size: number; left: number; top: number; delay: number }) {
  const id = useId().replace(/:/g, '');
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    t.value = withDelay(delay + 500, withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1));
  }, [calm, delay, t]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: 0.9 + t.value * 0.18 }, { rotate: `${-8 + t.value * 16}deg` }] }));
  return (
    <PopIn delay={delay} pointerEvents="none" style={{ position: 'absolute', left, top }}>
      <Animated.View style={anim}>
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id={`star${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFF09A" />
              <Stop offset="1" stopColor="#FFB300" />
            </LinearGradient>
          </Defs>
          <Polygon points={starPoints(size)} fill={`url(#star${id})`} stroke="#B87400" strokeWidth={2} strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </PopIn>
  );
}

/** Where the stars sit around the number, in hero coordinates; bigger milestones use more of them. */
const STAR_SPOTS = [
  { left: 22, top: 250, size: 40 },
  { left: 278, top: 236, size: 44 },
  { left: 40, top: 150, size: 26 },
  { left: 286, top: 140, size: 28 },
  { left: 8, top: 340, size: 24 },
  { left: 306, top: 330, size: 22 },
];

/** Light rays turning slowly behind everything. */
function Rays({ color, size }: { color: string; size: number }) {
  const calm = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    r.value = withRepeat(withTiming(360, { duration: 30000, easing: Easing.linear }), -1);
  }, [calm, r]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  const c = size / 2;
  const p = (ang: number, len: number) => `${c + Math.cos(ang) * len},${c + Math.sin(ang) * len}`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, anim]}>
      <Svg width={size} height={size}>
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return <Polygon key={i} points={`${p(a - 0.09, 40)} ${p(a, c)} ${p(a + 0.09, 40)}`} fill={color} opacity={i % 2 ? 0.18 : 0.32} />;
        })}
      </Svg>
    </Animated.View>
  );
}

/** One firework: lines bursting out from a point and fading, again and again. */
function Burst({ left, top, color, delay, size = 90 }: { left: number; top: number; color: string; delay: number; size?: number }) {
  const calm = useReducedMotion();
  const t = useSharedValue(calm ? 0.8 : 0);
  useEffect(() => {
    if (calm) return;
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 0 }), withTiming(0, { duration: 900 })), -1));
  }, [calm, delay, t]);
  const anim = useAnimatedStyle(() => ({ opacity: t.value < 0.05 ? 0 : 1 - t.value * 0.85, transform: [{ scale: 0.25 + t.value * 0.75 }] }));
  const c = size / 2;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: left - c, top: top - c, width: size, height: size }, anim]}>
      <Svg width={size} height={size}>
        <G>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <Line key={i} x1={c + Math.cos(a) * size * 0.14} y1={c + Math.sin(a) * size * 0.14} x2={c + Math.cos(a) * size * 0.46} y2={c + Math.sin(a) * size * 0.46} stroke={color} strokeWidth={3} strokeLinecap="round" />;
          })}
        </G>
      </Svg>
    </Animated.View>
  );
}

/** A soft round glow that fades to nothing at its edge (a box-shadow glow leaves a visible rim at this size). */
function SoftGlow({ color, size, strength = 1 }: { color: string; size: number; strength?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg pointerEvents="none" width={size} height={size} style={{ position: 'absolute' }}>
      <Defs>
        <RadialGradient id={`glow${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={strength} />
          <Stop offset="0.45" stopColor={color} stopOpacity={0.55 * strength} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#glow${id})`} />
    </Svg>
  );
}

/** A gentle heartbeat for the number once it has landed. */
function Heartbeat({ children }: { children: ReactNode }) {
  const calm = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (calm) return;
    s.value = withDelay(1400, withRepeat(withSequence(withTiming(1.05, { duration: 650, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) })), -1));
  }, [calm, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

/* ------------------------------------------------------------------ the hero */

/**
 * The centre of a streak celebration, after the milestone designs: Ollie in the milestone's pose on top, the big glossy
 * number counting up below him with "DAYS" and the "STREAK!" ribbon, gold stars around it and the milestone's own
 * background effect (sparkles, fireworks or turning rays). Every movement stands still under reduced motion.
 */
export function MilestoneAnimation({ days, theme, tier, pose }: { days: number; theme: MilestoneTheme; tier: MilestoneTier; pose: MilestonePose }) {
  const shown = useCountUp(days, 900 + Math.min(days, 100) * 5);
  const digits = String(days).length;
  const numberSize = digits >= 3 ? 124 : 164;
  // Sized for the final number, so the layout does not jump while it counts up.
  const numberWidth = Math.min(HERO_WIDTH, digits * numberSize * 0.66 + numberSize * 0.3);
  const fireworks = theme.effect === 'fireworks' || days >= 50;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${days} day streak. ${pose.label}.`} className="items-center" style={{ width: HERO_WIDTH }}>
      {/* Effects and glow, behind the number. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 150, left: 0, right: 0, height: 320, alignItems: 'center', justifyContent: 'center' }}>
        {theme.effect === 'rays' || days >= 30 ? <Rays color={theme.ribbonTop} size={440} /> : null}
        <SoftGlow color={theme.glow} size={420} />
      </View>
      {fireworks ? (
        <>
          <Burst left={52} top={110} color={theme.ribbonTop} delay={300} />
          <Burst left={292} top={84} color="#FFE45C" delay={900} size={110} />
          <Burst left={300} top={330} color={theme.numberTop} delay={1500} size={70} />
        </>
      ) : null}

      {/* A faint light behind Ollie, so his blue feathers stand clear of every background, blue ones included. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: -20, left: 0, right: 0, height: 270, alignItems: 'center', justifyContent: 'center' }}>
        <SoftGlow color="#FFFFFF" size={270} strength={0.22} />
      </View>
      <PopIn>
        <Float amplitude={4} tilt={2}>
          <Image source={pose.source} contentFit="contain" accessibilityElementsHidden style={{ width: 230, height: 230 }} />
        </Float>
      </PopIn>

      <View style={{ marginTop: -40 }}>
        <PopIn delay={140}>
          <Heartbeat>
            <GlossyText text={String(shown)} size={numberSize} width={numberWidth} theme={theme} />
          </Heartbeat>
        </PopIn>
      </View>
      <Rise delay={320} style={{ marginTop: -26 }}>
        <GlossyText text="DAYS" size={44} width={170} theme={theme} />
      </Rise>
      <PopIn delay={460} style={{ marginTop: -8 }}>
        <Ribbon theme={theme} />
      </PopIn>

      {STAR_SPOTS.slice(0, tier.stars).map((s, i) => (
        <Star key={i} {...s} delay={380 + i * 110} />
      ))}
    </View>
  );
}
