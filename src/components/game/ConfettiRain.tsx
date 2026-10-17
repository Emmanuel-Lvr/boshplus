import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

const COLORS = ['#FFC93C', '#3D5AFE', '#7C4DFF', '#FF4D6D', '#22C55E', '#FF9F1C'];

interface PieceSpec {
  x: number;
  size: number;
  round: boolean;
  color: string;
  delay: number;
  duration: number;
  drift: number;
  spin: number;
  /** Where the piece rests when the phone asks for less motion. */
  restY: number;
}

/** Fixed per piece so the shower looks random but renders the same every time (and in tests). */
function makePieces(count: number): PieceSpec[] {
  return Array.from({ length: count }, (_, i) => {
    const r = (n: number) => (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
    return {
      x: r(1),
      size: 6 + Math.round(r(2) * 6),
      round: r(3) > 0.6,
      color: COLORS[i % COLORS.length],
      delay: Math.round(r(4) * 1400),
      duration: 2200 + Math.round(r(5) * 1600),
      drift: (r(6) - 0.5) * 80,
      spin: 360 + Math.round(r(7) * 540),
      restY: r(8),
    };
  });
}

function Piece({ piece, width, height, calm, bursts }: { piece: PieceSpec; width: number; height: number; calm: boolean; bursts: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    t.value = withDelay(piece.delay, withRepeat(withTiming(1, { duration: piece.duration, easing: Easing.linear }), bursts, false));
  }, [calm, piece, t, bursts]);
  const anim = useAnimatedStyle(() => ({
    opacity: t.value === 0 || t.value === 1 ? 0 : 1,
    transform: [{ translateY: -30 + t.value * (height + 60) }, { translateX: Math.sin(t.value * Math.PI * 2) * piece.drift }, { rotate: `${t.value * piece.spin}deg` }],
  }));
  const shape = {
    position: 'absolute' as const,
    left: piece.x * width,
    width: piece.size,
    height: piece.round ? piece.size : piece.size * 1.6,
    borderRadius: piece.round ? piece.size / 2 : 2,
    backgroundColor: piece.color,
  };
  // Standing still: a scatter across the top third of the screen instead of a shower.
  if (calm) return <View style={[shape, { top: piece.restY * height * 0.35, opacity: 0.85 }]} />;
  return <Animated.View style={[shape, { top: 0 }, anim]} />;
}

/** A shower of confetti over the whole screen, falling `bursts` times: a big moment. Never takes taps. */
export function ConfettiRain({ count = 36, bursts = 3 }: { count?: number; bursts?: number }) {
  const calm = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(() => makePieces(count), [count]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Piece key={i} piece={p} width={width} height={height} calm={calm} bursts={bursts} />
      ))}
    </View>
  );
}
