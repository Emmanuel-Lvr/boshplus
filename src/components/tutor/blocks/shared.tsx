import { Component, useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Path, type PathProps } from 'react-native-svg';

import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { K, Row, T } from '@/components/kit';
import { latexToUnicode, plainMaths } from '@/lib/maths-text';

import { quiet } from '../quiet';

/**
 * Parts every lesson block is built from: the card, its small uppercase label, the motion (confetti, XP float, lines that
 * draw themselves) and the safety net that shows a block's words if drawing it ever fails.
 */

const SUB: Record<string, string> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' };

/**
 * Words inside a block, maths written readably. Ollie is asked to put maths between dollar signs, but sometimes writes
 * bare LaTeX ("V_s = 240 \\times 2"); that is cleaned too, and one-letter subscripts become real ones (Vₛ).
 */
export function blockText(text: string): string {
  let out = plainMaths(text);
  if (/\\[a-zA-Z]+/.test(out)) out = latexToUnicode(out);
  return out.replace(/([A-Za-z])_\{?([0-9aehijklmnoprstuvx])\}?(?![A-Za-z0-9])/g, (m, base: string, sub: string) => (SUB[sub] ? base + SUB[sub] : m));
}

/** A block's card: the label on the left, anything on the right (zoom, Run), then the block. */
export function BlockCard({
  label,
  art,
  labelColor,
  right,
  children,
  pad = 14,
  style,
}: {
  label?: string;
  /** The illustrated icon before the label. */
  art?: ArtName;
  labelColor?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Kept for callers; every block card is flat now (no raised edge). */
  flat?: boolean;
  pad?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const q = quiet();
  return (
    <View
      style={[
        {
          borderRadius: 18,
          borderWidth: 1.5,
          borderColor: q.line,
          backgroundColor: q.page,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {label || right ? (
        <Row
          between
          gap={8}
          style={{
            paddingHorizontal: pad,
            paddingTop: 12,
            paddingBottom: 4,
            minHeight: 40,
          }}
        >
          {label ? <BlockLabel text={label} art={art} color={labelColor} /> : <View />}
          {right}
        </Row>
      ) : null}
      <View style={{ padding: pad, paddingTop: label || right ? 6 : pad }}>{children}</View>
    </View>
  );
}

export function BlockLabel({ text, color, art }: { text: string; color?: string; art?: ArtName }) {
  const label = (
    <T k="tag" color={color ?? quiet().accentInk} style={{ letterSpacing: 0.7, flexShrink: 1 }} numberOfLines={1}>
      {text.toUpperCase()}
    </T>
  );
  if (!art) return label;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 }}>
      <ArtIcon name={art} size={24} />
      {label}
    </View>
  );
}

/** A plain hairline frame with an illustrated label, for parts that are not cards of their own (a formula, key words). */
export function BlockFrame({ label, art, children }: { label: string; art: ArtName; children: ReactNode }) {
  const q = quiet();
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}>
      <BlockLabel text={label} art={art} />
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ motion */

const BITS = [K.gold, K.violet, K.mint, K.rose, '#19c6e6', K.blue];

/** A small burst of confetti from one point: a right answer. Stands still (and shows nothing) under Reduce Motion. */
export function Burst({ x, y }: { x: number; y: number }) {
  const calm = useReducedMotion();
  if (calm) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 0, height: 0 }}>
      {Array.from({ length: 12 }, (_, i) => (
        <Bit key={i} angle={i * 30 + 8} color={BITS[i % BITS.length]} delay={(i % 3) * 40} />
      ))}
    </View>
  );
}

function Bit({ angle, color, delay }: { angle: number; color: string; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) }));
  }, [t, delay]);
  const rad = (angle * Math.PI) / 180;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateX: Math.sin(rad) * 58 * t.value }, { translateY: -Math.cos(rad) * 58 * t.value }, { rotate: `${angle + t.value * 180}deg` }, { scale: 1 - t.value * 0.5 }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: -4,
          top: -4,
          width: 8,
          height: 8,
          borderRadius: 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** "+5 XP" rising and fading out. */
export function XpFloat({ xp, style }: { xp: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const t = useSharedValue(calm ? 0.5 : 0);
  useEffect(() => {
    if (!calm)
      t.value = withTiming(1, {
        duration: 1300,
        easing: Easing.out(Easing.quad),
      });
  }, [t, calm]);
  const anim = useAnimatedStyle(() => ({
    opacity: calm ? 1 : t.value < 0.2 ? t.value * 5 : 1 - (t.value - 0.2) / 0.8,
    transform: [{ translateY: 6 - t.value * 40 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          borderRadius: 99,
          paddingHorizontal: 8,
          paddingVertical: 2,
          backgroundColor: K.gold,
        },
        style,
        anim,
      ]}
    >
      <T k="lbl" w="900" color="#5c4500">
        +{xp} XP
      </T>
    </Animated.View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * A line that draws itself, the way a teacher draws on the board. `length` is the path's rough length in drawing units
 * (a little too long is fine). Drawn whole at once under Reduce Motion.
 */
export function DrawPath({ length, delay = 0, duration = 1000, ...props }: PathProps & { length: number; delay?: number; duration?: number }) {
  const calm = useReducedMotion();
  const offset = useSharedValue(calm ? 0 : length);
  useEffect(() => {
    if (!calm) offset.value = withDelay(delay, withTiming(0, { duration, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }));
  }, [offset, calm, delay, duration]);
  const animated = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return <AnimatedPath {...props} strokeDasharray={[length, length]} animatedProps={animated} />;
}

/** Something that pops in after `delay`: a diagram's numbered labels. */
export function PopLater({ delay, children, style }: { delay: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const s = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) s.value = withDelay(delay, withSequence(withTiming(1.18, { duration: 220 }), withTiming(1, { duration: 140 })));
  }, [s, calm, delay]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
    opacity: Math.min(1, s.value * 2),
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Fades and rises in once: a block arriving. */
export function Arrive({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const t = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) t.value = withDelay(delay, withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
  }, [t, calm, delay]);
  const anim = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * 10 }],
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/* ------------------------------------------------------------------ safety net */

/** If a block ever throws while drawing, its words are shown instead and the rest of the lesson carries on. */
export class BlockBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[tutor] a lesson block could not be drawn', error instanceof Error ? error.message : error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
